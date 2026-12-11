
// Appended to the generated crate's src/lib.rs by CI. Test code only. LexLean's generated matrix-vector product over
// BF16 weight bytes (`run`) against plain Rust: every weight is its value times 2^q truncated toward zero, each row is
// the exact integer sum of weight times x. Same answers, and the time.
#[cfg(test)]
mod matvec_test {
    use super::*;
    use std::time::Instant;

    fn bytes(v: Vec<u8>) -> Bytes { Bytes(std::rc::Rc::from(v)) }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |tail, &x| List::cons(x, tail)) }

    fn fixed(bits: u16, q: i32) -> i64 { ((f32::from_bits((bits as u32) << 16) as f64) * (2f64).powi(q)).trunc() as i64 }

    fn plain(w: &[u16], rows: usize, cols: usize, q: i32, x: &[i64]) -> Vec<i64> {
        (0..rows).map(|r| (0..cols).map(|c| fixed(w[r * cols + c], q) * x[c]).sum()).collect()
    }

    #[test]
    fn matvec_matches() {
        let (rows, cols, q) = (64usize, 64usize, 16i32);
        let mut seed = 0x2545f4914f6cdd1du64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; seed };
        // Weights between about 2^-7 and 2^3 in size, both signs: exponent field 120..=130.
        let w: Vec<u16> = (0..rows * cols).map(|_| { let r = next(); (((r >> 20) & 1) << 15 | (120 + (r >> 8) % 11) << 7 | (r & 127)) as u16 }).collect();
        let x: Vec<i64> = (0..cols).map(|_| (next() % 65536) as i64 - 32768).collect();
        let b = bytes(w.iter().flat_map(|v| v.to_le_bytes()).collect());
        let lx = list(&x);
        let want = plain(&w, rows, cols, q, &x);
        let got = match run(b.clone(), rows as u64, cols as u64, q as u64, lx.clone()) {
            Ok(l) => l,
            Err(_) => panic!("matvec: the generated run returned an error"),
        };
        assert_eq!(length_list(got.clone()), rows as u64);
        for (r, &wanted) in want.iter().enumerate() { assert_eq!(index_list(got.clone(), r as u64), Some(wanted), "row {r}"); }
        let reps = 20;
        let t = Instant::now();
        for _ in 0..reps { std::hint::black_box(plain(std::hint::black_box(&w), rows, cols, q, &x)); }
        let tp = t.elapsed().as_secs_f64() / reps as f64;
        let t = Instant::now();
        for _ in 0..reps { let _ = std::hint::black_box(run(std::hint::black_box(b.clone()), rows as u64, cols as u64, q as u64, lx.clone())); }
        let tg = t.elapsed().as_secs_f64() / reps as f64;
        println!("matvec {rows}x{cols} q={q} same answer; plain={:.1}us generated={:.1}us ratio={:.1}", tp * 1e6, tg * 1e6, tg / tp);
    }
}
