//! One step, done once per model and kept by its κ: tokenizer.json in, R4's `UORTK13` bytes out.
//! This step parses JSON and so is not part of the engine; the engine only ever loads the bytes.

use lexlean_r4_wasm::holo_geometric_runtime::HoloTok13;
use std::cell::RefCell;

thread_local! {
    static OUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut v: Vec<u64> = Vec::with_capacity(len.div_ceil(8).max(1));
    let p = v.as_mut_ptr() as *mut u8;
    core::mem::forget(v);
    p
}

#[no_mangle]
pub extern "C" fn release(ptr: *mut u8, len: usize) {
    // SAFETY: `ptr` and `len` are exactly what `alloc` returned and was given.
    unsafe { drop(Vec::from_raw_parts(ptr as *mut u64, 0, len.div_ceil(8).max(1))) }
}

/// Compiles tokenizer.json; returns the byte count of the result, or -1.
#[no_mangle]
pub extern "C" fn convert(ptr: *const u8, len: usize) -> i32 {
    // SAFETY: a region from `alloc` of `len` bytes.
    let raw = unsafe { core::slice::from_raw_parts(ptr, len) };
    let Ok(text) = core::str::from_utf8(raw) else { return -1 };
    match HoloTok13::from_hf_tokenizer_json(text) {
        Ok((_, bytes)) => OUT.with(|o| {
            *o.borrow_mut() = bytes;
            o.borrow().len() as i32
        }),
        Err(_) => -1,
    }
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    OUT.with(|o| o.borrow().as_ptr())
}
