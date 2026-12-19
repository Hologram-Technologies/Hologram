
// ---- Added by CI after patch.py: the same exact product through hologram-compute's gemv_i32_i64_omajor
// ---- (hologram-compute PR 246), which picks AVX2, NEON or wasm SIMD128 at run time. Rows are split over
// ---- threads here; each row is one whole integer dot, so the split cannot change any result.
mod wide {
    use hologram_compute::cpu::simd::gemv_i32_i64_omajor;
    pub fn product(weights: &[i32], cols: usize, largest_weight: i64, input: &[i32], out: &mut [i64], threads: usize) -> Result<(), ()> {
        assert!(cols > 0 && input.len() == cols && weights.len() == out.len() * cols);
        let threads = if weights.len() < 8 << 20 { 1 } else { threads.max(1) };
        let rows_each = out.len().div_ceil(threads).max(1);
        let failed = std::sync::atomic::AtomicBool::new(false);
        std::thread::scope(|scope| {
            for (part, w) in out.chunks_mut(rows_each).zip(weights.chunks(rows_each * cols)) {
                let failed = &failed;
                scope.spawn(move || {
                    let n = part.len();
                    if !gemv_i32_i64_omajor(input, w, largest_weight as u64, part, cols, n) { failed.store(true, std::sync::atomic::Ordering::Relaxed); }
                    else { for o in part.iter_mut() { *o /= 1i64 << 20; } }
                });
            }
        });
        if failed.into_inner() { Err(()) } else { Ok(()) }
    }
}
