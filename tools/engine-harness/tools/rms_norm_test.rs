
// Appended to the generated crate's src/lib.rs by CI. LexLean's generated integer RMSNorm (`run`) against the same
// rule in plain Rust: root = floor square root of (sum of squares / count + epsilon); each x times 2^q, divided by
// the root, truncated toward zero.
#[cfg(test)]
mod rms_norm_test {
    use super::*;
    use std::time::Instant;

    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |tail, &x| List::cons(x, tail)) }

    fn root(n: i64) -> i64 {
        let mut r: i64 = 0;
        for k in (0..31).rev() { let c = r + (1i64 << k); if c * c <= n { r = c; } }
        r
    }

    fn plain(x: &[i64], q: u32, eps: i64) -> Vec<i64> {
        let sum: i64 = x.iter().map(|v| v * v).sum();
        let by = root(sum / x.len() as i64 + eps);
        x.iter().map(|v| if by == 0 { 0 } else { (v << q) / by }).collect()
    }

    #[test]
    fn rms_norm_matches() {
        let (n, q, eps) = (1024usize, 16u32, 4i64);
        let mut seed = 0x9e3779b97f4a7c15u64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; seed };
        let x: Vec<i64> = (0..n).map(|_| (next() % 2_000_001) as i64 - 1_000_000).collect();
        let lx = list(&x);
        let want = plain(&x, q, eps);
        let got = match run(lx.clone(), q as u64, eps) { Ok(l) => l, Err(_) => panic!("rms norm: run returned an error") };
        assert_eq!(length_list(got.clone()), n as u64);
        for (i, &w) in want.iter().enumerate() { assert_eq!(index_list(got.clone(), i as u64), Some(w), "element {i}"); }
        let reps = 200;
        let t = Instant::now();
        for _ in 0..reps { std::hint::black_box(plain(std::hint::black_box(&x), q, eps)); }
        let tp = t.elapsed().as_secs_f64() / reps as f64;
        let t = Instant::now();
        for _ in 0..reps { let _ = std::hint::black_box(run(std::hint::black_box(lx.clone()), q as u64, eps)); }
        let tg = t.elapsed().as_secs_f64() / reps as f64;
        println!("rms norm n={n} q={q} same answer; plain={:.1}us generated={:.1}us ratio={:.1}", tp * 1e6, tg * 1e6, tg / tp);
    }
}
