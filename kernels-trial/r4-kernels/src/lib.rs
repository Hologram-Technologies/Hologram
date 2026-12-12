//! R4's integer inference kernels, scalar form only.
//!
//! Taken from lexlean-r4 (Casey-allard/lexlean-r4, MIT OR Apache-2.0), file
//! `crates/wasm/src/holo_geometric_runtime.rs`, the scalar branches of `dot_i4_group32` and
//! `dot_i8_group32`. Loops are written as `while` over indices and every add wraps, so the
//! lift sees plain integer MIR: no iterators, no SIMD, no heap, no unsafe.
#![no_std]

/// Dot product of 32 `int8` weights with 32 `i16` activations, summed in `i32` with wrapping adds.
pub fn dot_i8_group32(w: &[i8; 32], act: &[i16; 32]) -> i32 {
    let mut dot: i32 = 0;
    let mut k: usize = 0;
    while k < 32 {
        dot = dot.wrapping_add((w[k] as i32).wrapping_mul(act[k] as i32));
        k += 1;
    }
    dot
}

/// Dot product of 32 `int4` weights packed two per byte (`packed[k] = (q[k] + 8) | ((q[k + 16] + 8) << 4)`)
/// with 32 `i16` activations.
pub fn dot_i4_group32(packed: &[u8; 16], act: &[i16; 32]) -> i32 {
    let mut dot: i32 = 0;
    let mut k: usize = 0;
    while k < 16 {
        let b = packed[k];
        let q0 = ((b & 15) as i32) - 8;
        let q1 = ((b >> 4) as i32) - 8;
        dot = dot
            .wrapping_add(q0.wrapping_mul(act[k] as i32))
            .wrapping_add(q1.wrapping_mul(act[k + 16] as i32));
        k += 1;
    }
    dot
}
