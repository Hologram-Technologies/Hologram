//! The matrix product of the proved forward pass, exactly, at speed.
//!
//! The model (AI engine session's Model.Forward) computes, for each row of a weight matrix,
//! the exact integer sum of weight times input, then divides by 2^20 toward zero. Weights are
//! integers at scale 2^20, inputs and results at scale 2^16. This file gives the same integers,
//! never wrapping: a product either is proved in advance not to overflow and runs the fast loop,
//! or runs the checked loop and reports overflow. Hand-written host code; its claim to equal the
//! model's product is the tests below and, on real weights, a token-for-token comparison not yet run.

/// Bits dropped after the sum: weights carry 20 fractional bits.
pub const Q: u32 = 20;

#[derive(Debug, PartialEq, Eq)]
pub struct Overflow;

/// The largest size of any number in the slice.
pub fn largest(values: &[i32]) -> i64 { values.iter().map(|v| (*v as i64).abs()).max().unwrap_or(0) }

/// True when no row sum over `cols` terms can leave i64, given the largest weight and input sizes.
pub fn cannot_overflow(largest_weight: i64, largest_input: i64, cols: usize) -> bool {
    (largest_weight as i128) * (largest_input as i128) * (cols as i128) <= i64::MAX as i128
}

/// One row with every step checked: the reference the fast loop must equal.
pub fn row_checked(weights: &[i32], input: &[i32]) -> Result<i64, Overflow> {
    let mut sum = 0i64;
    for (w, x) in weights.iter().zip(input) {
        sum = sum.checked_add((*w as i64).checked_mul(*x as i64).ok_or(Overflow)?).ok_or(Overflow)?;
    }
    Ok(sum / (1i64 << Q))
}

#[inline]
fn row_fast(weights: &[i32], input: &[i32]) -> i64 {
    // Four running sums so the compiler can keep four lanes; integer addition is exact in any order.
    let mut s = [0i64; 4];
    let n = weights.len() / 4 * 4;
    for (w, x) in weights[..n].chunks_exact(4).zip(input[..n].chunks_exact(4)) {
        for i in 0..4 { s[i] += w[i] as i64 * x[i] as i64; }
    }
    let mut sum = s[0] + s[1] + s[2] + s[3];
    for i in n..weights.len() { sum += weights[i] as i64 * input[i] as i64; }
    sum / (1i64 << Q)
}

/// `out[r]` = (sum over c of weights[r * cols + c] * input[c]) / 2^20, toward zero, for every row.
/// `largest_weight` is the matrix's largest size, found once when it is loaded.
pub fn product(weights: &[i32], cols: usize, largest_weight: i64, input: &[i32], out: &mut [i64], threads: usize) -> Result<(), Overflow> {
    assert!(cols > 0 && input.len() == cols && weights.len() == out.len() * cols);
    let safe = cannot_overflow(largest_weight, largest(input), cols);
    // Starting threads costs more than a small product takes (measured): only the large ones are split.
    let threads = if weights.len() < 8 << 20 { 1 } else { threads };
    let rows_each = out.len().div_ceil(threads.max(1)).max(1);
    let failed = std::sync::atomic::AtomicBool::new(false);
    std::thread::scope(|scope| {
        for (part, w) in out.chunks_mut(rows_each).zip(weights.chunks(rows_each * cols)) {
            let failed = &failed;
            scope.spawn(move || {
                for (o, row) in part.iter_mut().zip(w.chunks_exact(cols)) {
                    if safe { *o = row_fast(row, input); } else {
                        match row_checked(row, input) { Ok(v) => *o = v, Err(_) => { failed.store(true, std::sync::atomic::Ordering::Relaxed); return; } }
                    }
                }
            });
        }
    });
    if failed.into_inner() { Err(Overflow) } else { Ok(()) }
}

/// A BF16 weight as the model reads it: its value times 2^20, toward zero. Nothing for a value that is not finite or does not fit.
pub fn weight_from_bf16(bits: u16) -> Option<i32> {
    let value = f32::from_bits((bits as u32) << 16);
    if !value.is_finite() { return None; }
    // Exact: a BF16 value has 8 significant bits, so times 2^20 is exact in f64 and truncation is the model's.
    let scaled = (value as f64 * (1u64 << Q) as f64).trunc();
    if scaled < i32::MIN as f64 || scaled > i32::MAX as f64 { None } else { Some(scaled as i32) }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }

    #[test]
    fn fast_equals_checked_on_many_products() {
        let mut seed = 0x9e3779b97f4a7c15u64;
        for (rows, cols, wbits, xbits) in [(7, 1, 31, 31), (5, 3, 31, 20), (33, 1024, 22, 21), (17, 3072, 26, 24), (9, 1023, 31, 31), (64, 1024, 12, 17)] {
            let w: Vec<i32> = (0..rows * cols).map(|_| (rng(&mut seed) as i64 % (1i64 << wbits)) as i32 * if rng(&mut seed) & 1 == 0 { 1 } else { -1 }).collect();
            let x: Vec<i32> = (0..cols).map(|_| (rng(&mut seed) as i64 % (1i64 << xbits)) as i32 * if rng(&mut seed) & 1 == 0 { 1 } else { -1 }).collect();
            let mut out = vec![0i64; rows];
            let got = product(&w, cols, largest(&w), &x, &mut out, 4);
            let want: Result<Vec<i64>, Overflow> = w.chunks_exact(cols).map(|r| row_checked(r, &x)).collect();
            match want { Ok(v) => { assert_eq!(got, Ok(())); assert_eq!(out, v, "{rows}x{cols}"); } Err(_) => assert_eq!(got, Err(Overflow)) }
        }
    }

    #[test]
    fn division_is_toward_zero_and_overflow_is_reported() {
        let one = 1i32 << Q;
        let mut out = [0i64; 2];
        // -1.5 and 1.5 at scale 2^16 times a weight of one: toward zero, not down.
        product(&[one, one, -one, -one], 2, one as i64, &[-98303, -1], &mut out, 1).unwrap();
        assert_eq!(out, [-98304, 98304]);
        product(&[1, 0], 2, 1, &[-1, 0], &mut out[..1], 1).unwrap();
        assert_eq!(out[0], 0, "a small negative sum is zero, where a shift would give -1");
        let big = vec![i32::MAX; 8];
        assert_eq!(product(&big, 8, i32::MAX as i64, &big, &mut [0i64; 1], 1), Err(Overflow));
        assert!(!cannot_overflow(i32::MAX as i64, i32::MAX as i64, 8));
        // Sizes as real weights and hidden values have them are safe; the widest the formats allow are not, and take the checked loop.
        assert!(cannot_overflow(4 << Q, 100 << 16, 3072));
        assert!(!cannot_overflow(2047 << Q, 32767 << 16, 3072));
    }

    #[test]
    fn bf16_weights_scale_exactly() {
        assert_eq!(weight_from_bf16(0x3f80), Some(1 << Q)); // 1.0
        assert_eq!(weight_from_bf16(0xbf00), Some(-(1 << (Q - 1)))); // -0.5
        assert_eq!(weight_from_bf16(0x0000), Some(0));
        assert_eq!(weight_from_bf16(0x7f80), None); // infinity
        assert_eq!(weight_from_bf16(0x4500), None); // 2048: times 2^20 leaves i32
        assert_eq!(weight_from_bf16(0x3a83), Some(((f32::from_bits(0x3a83_0000) as f64) * 1048576.0).trunc() as i32));
    }

    /// Speed, not correctness: `cargo test --release exact -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn speed() {
        let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1);
        let mut seed = 7u64;
        for (name, rows, cols) in [("attention 1024x1024", 1024, 1024), ("mlp up 3072x1024", 3072, 1024), ("mlp down 1024x3072", 1024, 3072), ("scores part 32768x1024", 32768, 1024)] {
            let w: Vec<i32> = (0..rows * cols).map(|_| (rng(&mut seed) % (1 << 22)) as i32 - (1 << 21)).collect();
            let x: Vec<i32> = (0..cols).map(|_| (rng(&mut seed) % (1 << 22)) as i32 - (1 << 21)).collect();
            let mut out = vec![0i64; rows];
            let big = largest(&w);
            for t in [1, threads] {
                let reps = (200_000_000 / (rows * cols)).max(3);
                let start = std::time::Instant::now();
                for _ in 0..reps { product(&w, cols, big, &x, &mut out, t).unwrap(); }
                let s = start.elapsed().as_secs_f64() / reps as f64;
                println!("{name}: {t} thread(s) {:.0} microseconds, {:.2} billion multiply-adds a second", s * 1e6, (rows * cols) as f64 / s / 1e9);
            }
        }
    }
}
