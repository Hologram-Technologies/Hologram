//! Wasm exports for the differential test. The SIMD bodies are R4's (lexlean-r4,
//! `holo_geometric_runtime.rs`, MIT OR Apache-2.0), unchanged apart from the function names.
#![no_std]

#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

/// One input slot the harness fills: 32 i8 weights, 16 packed int4 bytes, 32 i16 activations.
#[repr(C, align(16))]
pub struct Slot {
    pub w8: [i8; 32],
    pub w4: [u8; 16],
    pub act: [i16; 32],
}

static mut SLOT: Slot = Slot { w8: [0; 32], w4: [0; 16], act: [0; 32] };

#[no_mangle]
pub extern "C" fn slot() -> *mut Slot {
    core::ptr::addr_of_mut!(SLOT)
}

fn read() -> &'static Slot {
    unsafe { &*core::ptr::addr_of!(SLOT) }
}

#[no_mangle]
pub extern "C" fn i8_scalar() -> i32 {
    let s = read();
    r4_kernels::dot_i8_group32(&s.w8, &s.act)
}

#[no_mangle]
pub extern "C" fn i4_scalar() -> i32 {
    let s = read();
    r4_kernels::dot_i4_group32(&s.w4, &s.act)
}

#[no_mangle]
pub extern "C" fn i8_simd() -> i32 {
    let s = read();
    let (w, act) = (&s.w8, &s.act);
    unsafe {
        let w_lo = v128_load(w.as_ptr() as *const v128);
        let w_hi = v128_load(w.as_ptr().add(16) as *const v128);
        let d0 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_lo), v128_load(act.as_ptr() as *const v128));
        let d1 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_lo), v128_load(act.as_ptr().add(8) as *const v128));
        let d2 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_hi), v128_load(act.as_ptr().add(16) as *const v128));
        let d3 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_hi), v128_load(act.as_ptr().add(24) as *const v128));
        let sum4 = i32x4_add(i32x4_add(d0, d1), i32x4_add(d2, d3));
        i32x4_extract_lane::<0>(sum4)
            .wrapping_add(i32x4_extract_lane::<1>(sum4))
            .wrapping_add(i32x4_extract_lane::<2>(sum4))
            .wrapping_add(i32x4_extract_lane::<3>(sum4))
    }
}

#[no_mangle]
pub extern "C" fn i4_simd() -> i32 {
    let s = read();
    let (packed, act) = (&s.w4, &s.act);
    unsafe {
        let p = v128_load(packed.as_ptr() as *const v128);
        let mask_lo = u8x16_splat(0x0f);
        let bias = i8x16_splat(8);
        let w_lo_i8 = i8x16_sub(v128_and(p, mask_lo), bias);
        let w_hi_i8 = i8x16_sub(u8x16_shr(p, 4), bias);
        let w0 = i16x8_extend_low_i8x16(w_lo_i8);
        let w1 = i16x8_extend_high_i8x16(w_lo_i8);
        let w2 = i16x8_extend_low_i8x16(w_hi_i8);
        let w3 = i16x8_extend_high_i8x16(w_hi_i8);
        let a0 = v128_load(act.as_ptr() as *const v128);
        let a1 = v128_load(act.as_ptr().add(8) as *const v128);
        let a2 = v128_load(act.as_ptr().add(16) as *const v128);
        let a3 = v128_load(act.as_ptr().add(24) as *const v128);
        let sum4 = i32x4_add(
            i32x4_add(i32x4_dot_i16x8(w0, a0), i32x4_dot_i16x8(w1, a1)),
            i32x4_add(i32x4_dot_i16x8(w2, a2), i32x4_dot_i16x8(w3, a3)),
        );
        i32x4_extract_lane::<0>(sum4)
            .wrapping_add(i32x4_extract_lane::<1>(sum4))
            .wrapping_add(i32x4_extract_lane::<2>(sum4))
            .wrapping_add(i32x4_extract_lane::<3>(sum4))
    }
}

/// Timing loop: runs one kernel `n` times over the slot and folds the results, so the work is not removed.
#[no_mangle]
pub extern "C" fn bench(which: i32, n: i32) -> i32 {
    let mut acc: i32 = 0;
    let mut i = 0;
    while i < n {
        let r = match which { 0 => i8_scalar(), 1 => i8_simd(), 2 => i4_scalar(), _ => i4_simd() };
        acc = acc.wrapping_add(r) ^ i;
        unsafe { core::ptr::write_volatile(core::ptr::addr_of_mut!(SLOT.act[0]), (acc & 0x7fff) as i16) };
        i += 1;
    }
    acc
}
