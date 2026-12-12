//! Integer-only inference behind a small C ABI.
//!
//! The runtime is R4's (`holo_geometric_runtime` in Casey-allard/lexlean-r4, MIT OR Apache-2.0):
//! Hugging Face safetensors (BF16, F16, F32) are decoded by integer bit operations into Q24 and
//! compiled in-stream to int4 and int8 matrices; every step after that is integer arithmetic.
//! This crate adds no arithmetic of its own. It holds one model and one context, and picks the
//! next token greedily: the highest score, the lowest id on a tie. So a reply is a pure function
//! of the model's bytes and the prompt's tokens.
//!
//! Calls return 0 or a non-negative count on success and a negative code on refusal.

use lexlean_r4_wasm::holo_geometric_runtime::{HfRepoHoloStreamCompiler, HoloTok13, HoloV13Model};

mod config;
mod state;
use std::cell::RefCell;

const NOT_READY: i32 = -1;
const REFUSED: i32 = -2;
const BAD_TEXT: i32 = -3;

#[derive(Default)]
struct Engine {
    compiler: Option<HfRepoHoloStreamCompiler>,
    model: Option<HoloV13Model>,
    /// The tokenizer on its own, held from `begin`, so text can be encoded and decoded before any weights arrive.
    tokenizer: Option<HoloTok13>,
    context: Vec<u32>,
    out: Vec<u8>,
}

thread_local! {
    static ENGINE: RefCell<Engine> = RefCell::new(Engine::default());
}

fn bytes<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    if len == 0 {
        return &[];
    }
    // SAFETY: the host passes a region it obtained from `alloc` and filled, of `len` bytes.
    unsafe { core::slice::from_raw_parts(ptr, len) }
}

fn text<'a>(ptr: *const u8, len: usize) -> Option<&'a str> {
    core::str::from_utf8(bytes(ptr, len)).ok()
}

fn words<'a>(ptr: *const u32, len: usize) -> &'a [u32] {
    if len == 0 {
        return &[];
    }
    // SAFETY: as for `bytes`, a region of `len` u32 words from `alloc`.
    unsafe { core::slice::from_raw_parts(ptr, len) }
}

/// The best token of a scored list: highest score, lowest id on a tie.
fn best(scored: &[(u32, i32)]) -> Option<u32> {
    let mut pick: Option<(u32, i32)> = None;
    for &(id, score) in scored {
        pick = match pick {
            Some((pid, ps)) if ps > score || (ps == score && pid < id) => Some((pid, ps)),
            _ => Some((id, score)),
        };
    }
    pick.map(|(id, _)| id)
}

/// A host buffer of `len` bytes, 8-byte aligned. Freed with `release`.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut v: Vec<u64> = Vec::with_capacity(len.div_ceil(8).max(1));
    let p = v.as_mut_ptr() as *mut u8;
    core::mem::forget(v);
    p
}

/// Frees a buffer from `alloc` of the same `len`.
#[no_mangle]
pub extern "C" fn release(ptr: *mut u8, len: usize) {
    // SAFETY: `ptr` and `len` are exactly what `alloc` returned and was given.
    unsafe { drop(Vec::from_raw_parts(ptr as *mut u64, 0, len.div_ceil(8).max(1))) }
}

/// Starts compiling a model from its Hugging Face `config.json` text and its tokenizer compiled to
/// R4's `UORTK13` bytes. The config is read by `config::geometry`, integers only; no JSON parser runs here.
#[no_mangle]
pub extern "C" fn begin(id: *const u8, id_len: usize, config: *const u8, config_len: usize, tokenizer: *const u8, tokenizer_len: usize) -> i32 {
    let (Some(id), Some(config)) = (text(id, id_len), text(config, config_len)) else {
        return BAD_TEXT;
    };
    let Some(geometry) = config::geometry(config) else { return REFUSED };
    let Ok(tok) = HoloTok13::from_bytes(bytes(tokenizer, tokenizer_len)) else { return REFUSED };
    let Ok(alone) = HoloTok13::from_bytes(bytes(tokenizer, tokenizer_len)) else { return REFUSED };
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        match HfRepoHoloStreamCompiler::from_parts(id, &geometry, tok) {
            Ok(c) => {
                *e = Engine { compiler: Some(c), tokenizer: Some(alone), ..Engine::default() };
                0
            }
            Err(_) => REFUSED,
        }
    })
}

/// Adds one tensor: its name, safetensors dtype, shape and raw little-endian bytes.
#[no_mangle]
pub extern "C" fn tensor(name: *const u8, name_len: usize, dtype: *const u8, dtype_len: usize, shape: *const u32, rank: usize, raw: *const u8, raw_len: usize) -> i32 {
    let (Some(name), Some(dtype)) = (text(name, name_len), text(dtype, dtype_len)) else {
        return BAD_TEXT;
    };
    let shape: Vec<usize> = words(shape, rank).iter().map(|&d| d as usize).collect();
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(c) = e.compiler.as_mut() else { return NOT_READY };
        match c.push_tensor_bytes(name, dtype, &shape, bytes(raw, raw_len)) {
            Ok(()) => 0,
            Err(_) => REFUSED,
        }
    })
}

/// Finishes the model. Returns its vocabulary size.
#[no_mangle]
pub extern "C" fn finish() -> i32 {
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(c) = e.compiler.take() else { return NOT_READY };
        match c.finish_model() {
            Ok(m) => {
                let n = m.vocab_size as i32;
                e.model = Some(m);
                e.context.clear();
                n
            }
            Err(_) => REFUSED,
        }
    })
}

/// Encodes text to token ids into the output buffer (u32 little-endian). Returns the count.
#[no_mangle]
pub extern "C" fn encode(t: *const u8, len: usize) -> i32 {
    let Some(t) = text(t, len) else { return BAD_TEXT };
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(tok) = e.tokenizer.as_ref() else { return NOT_READY };
        let ids = tok.encode(t);
        e.out = ids.iter().flat_map(|id| id.to_le_bytes()).collect();
        ids.len() as i32
    })
}

/// Decodes token ids to UTF-8 bytes into the output buffer. Returns the byte count.
#[no_mangle]
pub extern "C" fn decode(ids: *const u32, n: usize) -> i32 {
    let ids = words(ids, n).to_vec();
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(tok) = e.tokenizer.as_ref() else { return NOT_READY };
        e.out = tok.decode(&ids).into_bytes();
        e.out.len() as i32
    })
}

/// The output buffer of the last `encode` or `decode`.
#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    ENGINE.with(|e| e.borrow().out.as_ptr())
}

/// Clears the context and the KV cache, so the next `prefill` starts a new sequence.
#[no_mangle]
pub extern "C" fn reset() -> i32 {
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        e.context.clear();
        if let Some(m) = e.model.as_mut() {
            let layers = m.n_layers;
            m.kv_cache.reset(layers);
        }
        0
    })
}

/// Runs the prompt's tokens and returns the first generated token.
#[no_mangle]
pub extern "C" fn prefill(ids: *const u32, n: usize) -> i32 {
    let ids = words(ids, n).to_vec();
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let e = &mut *e;
        let Some(m) = e.model.as_mut() else { return NOT_READY };
        // R4 passes the context with the new tokens already in it.
        e.context.extend_from_slice(&ids);
        let (scored, _, _) = m.prefill_tokens_tiled(&ids, &e.context, true, true);
        match scored.as_deref().and_then(best) {
            Some(id) => id as i32,
            None => REFUSED,
        }
    })
}

/// Feeds one token and returns the next.
#[no_mangle]
pub extern "C" fn step(tok: u32) -> i32 {
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let e = &mut *e;
        let Some(m) = e.model.as_mut() else { return NOT_READY };
        e.context.push(tok);
        let (scored, _, _) = m.step_token(tok, &e.context, true, true);
        match scored.as_deref().and_then(best) {
            Some(id) => id as i32,
            None => REFUSED,
        }
    })
}

/// The end-of-sequence token of the loaded model.
#[no_mangle]
pub extern "C" fn eos() -> i32 {
    ENGINE.with(|e| e.borrow().model.as_ref().map_or(NOT_READY, |m| m.eos_token_id as i32))
}

/// Saves the conversation state (the context and the model's cache) into the out buffer; returns its length.
/// The host names the bytes by their κ and keeps them, so the same start of a prompt is never computed twice.
#[no_mangle]
pub extern "C" fn save_state() -> i32 {
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(m) = e.model.as_ref() else { return NOT_READY };
        let bytes = state::save(&m.kv_cache, &e.context);
        let n = bytes.len() as i32;
        e.out = bytes;
        n
    })
}

/// Restores a state `save_state` wrote for this model; the next `prefill` or `step` continues from it.
#[no_mangle]
pub extern "C" fn load_state(ptr: *const u8, len: usize) -> i32 {
    ENGINE.with(|e| {
        let mut e = e.borrow_mut();
        let Some(n_layers) = e.model.as_ref().map(|m| m.n_layers) else { return NOT_READY };
        let Some((kv, context)) = state::load(bytes(ptr, len), n_layers) else { return REFUSED };
        if let Some(m) = e.model.as_mut() { m.kv_cache = kv; }
        e.context = context;
        0
    })
}

/// The BLAKE3 of `len` bytes, 32 bytes into the out buffer: the κ the host names a block by.
#[no_mangle]
pub extern "C" fn kappa(ptr: *const u8, len: usize) -> i32 {
    let digest = blake3::hash(bytes(ptr, len));
    ENGINE.with(|e| e.borrow_mut().out = digest.as_bytes().to_vec());
    32
}
