//! int8 vector search for the knowledge base (docs/RAG-ANYTHING.md): a query against n rows of k int8 values with one
//! scale each, scored by Hologram's `matmul_i8_pc_omajor` (wasm SIMD128), then the best `top` rows by a partial
//! insertion (no full sort). The rows live in this module's memory, written by the page through `alloc_bytes`.
#![no_std]
extern crate alloc;
use alloc::vec::Vec;
use hologram_compute::cpu::simd::matmul_i8_pc_omajor;

#[global_allocator]
static A: dlmalloc::GlobalDlmalloc = dlmalloc::GlobalDlmalloc;
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

/// `n` bytes the page may write, never freed (the page grows its matrix by asking for a larger one).
#[no_mangle]
pub extern "C" fn alloc_bytes(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n);
    let p = v.as_mut_ptr();
    core::mem::forget(v);
    p
}

/// scores[i] = q . rows[i] * scales[i] for i < n (k values a row), then the indices of the best `top` (at most 256)
/// into `best`, best first, and their scores into `best_scores`. Gives how many were written.
#[no_mangle]
pub unsafe extern "C" fn search(q: *const f32, rows: *const i8, scales: *const f32, scores: *mut f32, n: usize, k: usize, best: *mut u32, best_scores: *mut f32, top: usize) -> usize {
    if n == 0 || k == 0 || top == 0 { return 0; }
    let top = if top > 256 { 256 } else { top };
    let a = core::slice::from_raw_parts(q, k);
    let b = core::slice::from_raw_parts(rows, n * k);
    let s = core::slice::from_raw_parts(scales, n);
    let o = core::slice::from_raw_parts_mut(scores, n);
    matmul_i8_pc_omajor(a, b, s, o, 1, k, n);
    let t = core::slice::from_raw_parts_mut(best, top);
    let tv = core::slice::from_raw_parts_mut(best_scores, top);
    let mut c = 0usize;
    for i in 0..n {
        let x = o[i];
        if c < top || x > tv[c - 1] {
            let mut j = if c < top { c } else { top - 1 };
            while j > 0 && tv[j - 1] < x { tv[j] = tv[j - 1]; t[j] = t[j - 1]; j -= 1; }
            tv[j] = x; t[j] = i as u32;
            if c < top { c += 1; }
        }
    }
    c
}
