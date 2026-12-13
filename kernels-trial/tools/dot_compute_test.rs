
// Appended to the generated uor_dot_bytes crate's src/lib.rs by CI, with hologram-compute added as a dependency.
// LexLean's int8 dot (`run`, the definition) against hologram-compute's integer-only kernel `gemv_i8_i32_omajor`
// (the fast path): the same answer on every case, then the time of each for one 1024 by 4096 matrix-vector product.
#[cfg(test)]
mod dot_compute_test {
    use super::*;
    use hologram_compute::cpu::simd::gemv_i8_i32_omajor;
    use std::time::Instant;

    fn as_bytes(v: &[i8]) -> Bytes { Bytes::lit(&v.iter().map(|&x| x as u8).collect::<Vec<u8>>()) }

    fn defined(w: &[i8], x: &[i8]) -> i64 {
        match run(as_bytes(w), as_bytes(x)) { Ok(v) => v, Err(_) => panic!("dot compute: the generated run returned an error") }
    }

    fn plain(q: &[i8], bq: &[i8], out: &mut [i32], k: usize, n: usize) {
        for j in 0..n { out[j] = q.iter().zip(&bq[j * k..(j + 1) * k]).map(|(&a, &b)| a as i32 * b as i32).sum(); }
    }

    #[test]
    fn the_fast_kernel_is_the_lexlean_dot() {
        let mut seed = 0x2545f4914f6cdd1du64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; (seed >> 24) as u8 as i8 };
        // Single dots of many lengths, the whole i8 range, -128 included.
        let mut cases = 0usize;
        for &k in &[1usize, 2, 7, 15, 16, 17, 31, 64, 129, 1000, 4096] {
            for _ in 0..16 {
                let q: Vec<i8> = (0..k).map(|_| next()).collect();
                let w: Vec<i8> = (0..k).map(|_| next()).collect();
                let mut out = [0i32; 1];
                gemv_i8_i32_omajor(&q, &w, &mut out, k, 1);
                assert_eq!(out[0] as i64, defined(&w, &q), "k={k}");
                cases += 1;
            }
        }
        let extreme = vec![-128i8; 4096];
        let mut out = [0i32; 1];
        gemv_i8_i32_omajor(&extreme, &extreme, &mut out, 4096, 1);
        assert_eq!(out[0] as i64, defined(&extreme, &extreme));
        cases += 1;
        // A matrix: every output column of the fast kernel is the LexLean dot of that column.
        let (k, n) = (4096usize, 1024usize);
        let q: Vec<i8> = (0..k).map(|_| next()).collect();
        let bq: Vec<i8> = (0..k * n).map(|_| next()).collect();
        let mut fast = vec![0i32; n];
        gemv_i8_i32_omajor(&q, &bq, &mut fast, k, n);
        for j in (0..n).step_by(37) { assert_eq!(fast[j] as i64, defined(&bq[j * k..(j + 1) * k], &q), "column {j}"); cases += 1; }
        let mut slow = vec![0i32; n];
        plain(&q, &bq, &mut slow, k, n);
        assert_eq!(fast, slow);
        // Time for the whole product: the fast kernel, plain Rust, and LexLean's generated code one dot at a time.
        let reps = 20;
        let t = Instant::now();
        for _ in 0..reps { gemv_i8_i32_omajor(std::hint::black_box(&q), &bq, &mut fast, k, n); std::hint::black_box(&fast); }
        let tc = t.elapsed().as_secs_f64() / reps as f64;
        let t = Instant::now();
        for _ in 0..reps { plain(std::hint::black_box(&q), &bq, &mut slow, k, n); std::hint::black_box(&slow); }
        let tp = t.elapsed().as_secs_f64() / reps as f64;
        let (bw, bx) = (as_bytes(&bq[..k]), as_bytes(&q));
        let t = Instant::now();
        for _ in 0..n { let _ = std::hint::black_box(run(std::hint::black_box(bw.clone()), bx.clone())); }
        let tg = t.elapsed().as_secs_f64();
        let macs = (k * n) as f64;
        println!("dot compute: {cases} cases agree; {n}x{k} product: compute={:.0}us ({:.1} GMAC/s) plain={:.0}us generated={:.0}us; generated/compute ratio={:.0}", tc * 1e6, macs / tc / 1e9, tp * 1e6, tg * 1e6, tg / tc);
    }
}
