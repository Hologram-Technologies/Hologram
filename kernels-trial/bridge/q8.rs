
// ---- Added by bridge/patch_q8.py; everything above is LexLean's generated code, unchanged except that the
// ---- function generated from Kernel.BlockDot::rows was renamed ROWS_generated. It still answers whenever the
// ---- fast product cannot be shown to give the same integers.
// ---- The fast product works on the file's own bytes: an 8-bit weight block is 2 bytes of scale and 32 signed
// ---- bytes, exactly as llama.cpp's Q8_0 stores it. Nothing is decoded or copied.

pub fn ROWS(v0: Bytes, v1: u64, v2: List<i64>, v3: u64, v4: u64) -> R<List<i64>> {
    match q8::rows(&v0, v1, &v2, v3, v4) {
        Some(list) => Ok(list),
        None => ROWS_generated(v0, v1, v2, v3, v4),
    }
}

/// Quant.Forward::mapLinear: the same rows for each of several inputs (a run of prompt positions). Each weight
/// row is read once for all of them; every answer is the one q8::rows gives for that input alone.
#[allow(dead_code)]
pub fn MAPLINEAR(v0: Bytes, v1: u64, v2: u64, v3: u64, v4: List<List<i64>>) -> R<List<List<i64>>> {
    let xs = v4.items();
    match q8::rows_many(&v0, v3, &xs, v1, v2) {
        Some(out) => Ok(List::onto(out.into_iter().map(|v| List::onto(v, List::nil())).collect(), List::nil())),
        None => MAPLINEAR_generated(v0, v1, v2, v3, v4),
    }
}

mod q8 {
    use super::*;
    #[cfg(not(target_arch = "wasm32"))]
    use rayon::prelude::*;
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;
    use std::time::Instant;

    struct Spent { scan: Cell<f64>, product: Cell<f64>, convert: Cell<f64>, calls: Cell<u64>, terms: Cell<u64>, declined: Cell<u64>, batched: Cell<u64>, began: Instant }
    impl Drop for Spent {
        fn drop(&mut self) {
            println!("q8 bridge time: {:.2} s finding the largest scales once, {:.2} s in {} products ({:.2} billion multiply-adds, {:.2} a second), {:.2} s turning lists into slices and back, {} products left to the generated code, {} batched passes, of {:.2} s on this thread",
                self.scan.get(), self.product.get(), self.calls.get(), self.terms.get() as f64 / 1e9, self.terms.get() as f64 / 1e9 / self.product.get().max(1e-9), self.convert.get(), self.declined.get(), self.batched.get(), self.began.elapsed().as_secs_f64());
        }
    }
    thread_local! {
        static SPENT: Spent = Spent { scan: Cell::new(0.0), product: Cell::new(0.0), convert: Cell::new(0.0), calls: Cell::new(0), terms: Cell::new(0), declined: Cell::new(0), batched: Cell::new(0), began: Instant::now() };
        // The largest scale in a run of rows, kept with the bytes it was read from so the address stays theirs.
        static LARGEST: RefCell<HashMap<(usize, u64, u64, u64), (Rc<[u8]>, i64)>> = RefCell::new(HashMap::new());
    }
    fn spent(f: impl FnOnce(&Spent)) { let _ = SPENT.try_with(|s| f(s)); }

    /// The same line the thread prints when it ends, on demand (a WebAssembly program may end without it).
    pub fn summary() {
        spent(|s| println!("q8 bridge time: {:.2} s finding the largest scales once, {:.2} s in {} products ({:.2} billion multiply-adds, {:.2} a second), {:.2} s turning lists into slices and back, {} products left to the generated code, {} batched passes, of {:.2} s",
            s.scan.get(), s.product.get(), s.calls.get(), s.terms.get() as f64 / 1e9, s.terms.get() as f64 / 1e9 / s.product.get().max(1e-9), s.convert.get(), s.declined.get(), s.batched.get(), s.began.elapsed().as_secs_f64()));
    }

    /// A half-precision scale as the model reads it (Number.F16::fixedOf at 24): the value times 2^24, exactly.
    #[inline]
    pub fn scale_of(bits: u16) -> i64 {
        let (e, f) = (((bits >> 10) & 31) as u32, (bits & 1023) as i64);
        let size = if e == 31 { 0 } else if e == 0 { f } else { (1024 + f) << (e - 1) };
        if bits & 0x8000 != 0 { -size } else { size }
    }

    #[inline]
    fn row_plain(row: &[u8], x0: &[i16], x1: &[i16]) -> i64 {
        let mut sum = 0i64;
        for (b, block) in row.chunks_exact(34).enumerate() {
            let (mut s0, mut s1) = (0i64, 0i64);
            for (j, q) in block[2..].iter().enumerate() {
                let q = *q as i8 as i64;
                s0 += q * x0[b * 32 + j] as i64;
                s1 += q * x1[b * 32 + j] as i64;
            }
            sum += scale_of(u16::from_le_bytes([block[0], block[1]])) * (s0 + (s1 << 11));
        }
        sum
    }

    #[cfg(target_arch = "x86_64")]
    #[target_feature(enable = "avx2")]
    unsafe fn row_avx2(row: &[u8], x0: &[i16], x1: &[i16]) -> i64 {
        use std::arch::x86_64::*;
        let blocks = row.len() / 34;
        debug_assert!(x0.len() >= blocks * 32 && x1.len() >= blocks * 32);
        let mut sum = 0i64;
        for b in 0..blocks {
            let p = row.as_ptr().add(b * 34);
            let lo = _mm256_cvtepi8_epi16(_mm_loadu_si128(p.add(2) as *const __m128i));
            let hi = _mm256_cvtepi8_epi16(_mm_loadu_si128(p.add(18) as *const __m128i));
            let a0 = _mm256_loadu_si256(x0.as_ptr().add(b * 32) as *const __m256i);
            let a1 = _mm256_loadu_si256(x0.as_ptr().add(b * 32 + 16) as *const __m256i);
            let c0 = _mm256_loadu_si256(x1.as_ptr().add(b * 32) as *const __m256i);
            let c1 = _mm256_loadu_si256(x1.as_ptr().add(b * 32 + 16) as *const __m256i);
            // Each lane is at most 4 * 128 * 32768 = 2^24 in size, and a block's eight lanes together 2^27.
            let s0 = _mm256_add_epi32(_mm256_madd_epi16(lo, a0), _mm256_madd_epi16(hi, a1));
            let s1 = _mm256_add_epi32(_mm256_madd_epi16(lo, c0), _mm256_madd_epi16(hi, c1));
            let h = _mm256_hadd_epi32(s0, s1);
            let h = _mm256_hadd_epi32(h, h);
            let t = _mm_add_epi32(_mm256_castsi256_si128(h), _mm256_extracti128_si256(h, 1));
            let low = _mm_cvtsi128_si32(t) as i64;
            let high = _mm_extract_epi32(t, 1) as i64;
            sum += scale_of(u16::from_le_bytes([*p, *p.add(1)])) * (low + (high << 11));
        }
        sum
    }

    /// The same block sums with WebAssembly's 128-bit integer operations: eight 16-bit products into four 32-bit
    /// lanes at a time. A lane holds at most 4 * 128 * 32768 = 2^24 in size, so nothing wraps.
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    fn row_simd128(row: &[u8], x0: &[i16], x1: &[i16]) -> i64 {
        use std::arch::wasm32::*;
        let blocks = row.len() / 34;
        assert!(x0.len() >= blocks * 32 && x1.len() >= blocks * 32);
        let mut sum = 0i64;
        for b in 0..blocks {
            let block = &row[b * 34..b * 34 + 34];
            let (mut s0, mut s1) = (i32x4_splat(0), i32x4_splat(0));
            for h in 0..4 {
                let mut q = [0u8; 8];
                q.copy_from_slice(&block[2 + h * 8..10 + h * 8]);
                let w = i16x8_extend_low_i8x16(u64x2(u64::from_le_bytes(q), 0));
                let at = b * 32 + h * 8;
                let mut a = [0i16; 8];
                a.copy_from_slice(&x0[at..at + 8]);
                let mut c = [0i16; 8];
                c.copy_from_slice(&x1[at..at + 8]);
                s0 = i32x4_add(s0, i32x4_dot_i16x8(w, i16x8(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7])));
                s1 = i32x4_add(s1, i32x4_dot_i16x8(w, i16x8(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7])));
            }
            let low = (i32x4_extract_lane::<0>(s0) + i32x4_extract_lane::<1>(s0) + i32x4_extract_lane::<2>(s0) + i32x4_extract_lane::<3>(s0)) as i64;
            let high = (i32x4_extract_lane::<0>(s1) + i32x4_extract_lane::<1>(s1) + i32x4_extract_lane::<2>(s1) + i32x4_extract_lane::<3>(s1)) as i64;
            sum += scale_of(u16::from_le_bytes([block[0], block[1]])) * (low + (high << 11));
        }
        sum
    }

    fn row(row: &[u8], x0: &[i16], x1: &[i16], avx2: bool) -> i64 {
        #[cfg(target_arch = "x86_64")]
        if avx2 { return unsafe { row_avx2(row, x0, x1) }; }
        let _ = avx2;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        return row_simd128(row, x0, x1);
        #[allow(unreachable_code)]
        row_plain(row, x0, x1)
    }

    pub fn rows(w: &Bytes, cols: u64, x: &List<i64>, start: u64, left: u64) -> Option<List<i64>> {
        let made = rows_checked(w, cols, x, start, left);
        if made.is_none() { spent(|s| s.declined.set(s.declined.get() + 1)); }
        made
    }

    /// Every input's rows in one pass over the weight rows; None (the generated code answers) unless every input
    /// passes the same checks q8::rows makes for it alone.
    pub fn rows_many(w: &Bytes, cols: u64, xs: &[List<i64>], start: u64, left: u64) -> Option<Vec<Vec<i64>>> {
        if xs.is_empty() || cols == 0 || cols % 32 != 0 || left == 0 { return None; }
        let wide: Vec<Vec<i64>> = xs.iter().map(|x| x.items()).collect();
        if wide.iter().any(|v| v.len() as u64 != cols) { return None; }
        let largest_input = wide.iter().flat_map(|v| v.iter().map(|x| x.unsigned_abs())).max()?;
        if largest_input >= 1 << 26 { return None; }
        let limbs: Vec<(Vec<i16>, Vec<i16>)> = wide.iter().map(|v| (v.iter().map(|x| (*x & 2047) as i16).collect(), v.iter().map(|x| (*x >> 11) as i16).collect())).collect();
        let row_bytes = usize::try_from(cols / 32 * 34).ok()?;
        let from = usize::try_from(start).ok()?;
        let to = from.checked_add(row_bytes.checked_mul(usize::try_from(left).ok()?)?)?;
        let bytes = w.octets().get(from..to)?;
        let largest_scale = bytes.chunks_exact(34).map(|b| scale_of(u16::from_le_bytes([b[0], b[1]])).abs()).max().unwrap_or(0);
        if (largest_scale as i128) * 128 * (largest_input as i128) * (cols as i128) > i64::MAX as i128 { return None; }
        let t0 = Instant::now();
        #[cfg(target_arch = "x86_64")]
        let avx2 = std::is_x86_feature_detected!("avx2");
        #[cfg(not(target_arch = "x86_64"))]
        let avx2 = false;
        let m = limbs.len();
        // by_row[r * m + j]: row r for input j. A weight row stays in the processor's nearest cache across the inputs.
        let mut by_row = vec![0i64; left as usize * m];
        let one = |(o, r): (&mut [i64], &[u8])| { for (j, (x0, x1)) in limbs.iter().enumerate() { o[j] = row(r, x0, x1, avx2) / (1i64 << 24); } };
        #[cfg(target_arch = "wasm32")]
        by_row.chunks_exact_mut(m).zip(bytes.chunks_exact(row_bytes)).for_each(one);
        #[cfg(not(target_arch = "wasm32"))]
        by_row.par_chunks_exact_mut(m).zip(bytes.par_chunks_exact(row_bytes)).with_min_len(8).for_each(one);
        let out = (0..m).map(|j| (0..left as usize).map(|r| by_row[r * m + j]).collect()).collect();
        spent(|s| { s.product.set(s.product.get() + t0.elapsed().as_secs_f64()); s.calls.set(s.calls.get() + m as u64); s.terms.set(s.terms.get() + left * cols * m as u64); s.batched.set(s.batched.get() + 1); });
        Some(out)
    }

    fn rows_checked(w: &Bytes, cols: u64, x: &List<i64>, start: u64, left: u64) -> Option<List<i64>> {
        let t0 = Instant::now();
        let wide = x.items();
        if cols == 0 || cols % 32 != 0 || left == 0 || wide.len() as u64 != cols { return None; }
        // Inputs below 2^26 in size split exactly into an 11-bit limb and a signed 16-bit limb.
        let largest_input = wide.iter().map(|v| v.unsigned_abs()).max()?;
        if largest_input >= 1 << 26 { return None; }
        let x0: Vec<i16> = wide.iter().map(|v| (*v & 2047) as i16).collect();
        let x1: Vec<i16> = wide.iter().map(|v| (*v >> 11) as i16).collect();
        let row_bytes = usize::try_from(cols / 32 * 34).ok()?;
        let from = usize::try_from(start).ok()?;
        let to = from.checked_add(row_bytes.checked_mul(usize::try_from(left).ok()?)?)?;
        let bytes = w.octets().get(from..to)?;
        let t1 = Instant::now();
        let key = (Rc::as_ptr(&w.0) as *const u8 as usize, start, left, cols);
        let known = LARGEST.with(|m| m.borrow().get(&key).map(|e| e.1));
        let largest_scale = match known {
            Some(v) => v,
            None => {
                #[cfg(target_arch = "wasm32")]
                let chunks = bytes.chunks(row_bytes.max(34));
                #[cfg(not(target_arch = "wasm32"))]
                let chunks = bytes.par_chunks(row_bytes.max(34));
                let v = chunks.map(|r| r.chunks_exact(34).map(|b| scale_of(u16::from_le_bytes([b[0], b[1]])).abs()).max().unwrap_or(0)).max().unwrap_or(0);
                LARGEST.with(|m| m.borrow_mut().insert(key, (w.0.clone(), v)));
                v
            }
        };
        // No sum the model forms on the way can pass this bound, so its checked arithmetic cannot fail either.
        let bound = (largest_scale as i128) * 128 * (largest_input as i128) * (cols as i128);
        if bound > i64::MAX as i128 { return None; }
        let t2 = Instant::now();
        #[cfg(target_arch = "x86_64")]
        let avx2 = std::is_x86_feature_detected!("avx2");
        #[cfg(not(target_arch = "x86_64"))]
        let avx2 = false;
        let mut out = vec![0i64; left as usize];
        let one = |(o, r): (&mut i64, &[u8])| { *o = row(r, &x0, &x1, avx2) / (1i64 << 24); };
        #[cfg(target_arch = "wasm32")]
        out.iter_mut().zip(bytes.chunks_exact(row_bytes)).for_each(one);
        #[cfg(not(target_arch = "wasm32"))]
        if bytes.len() < 1 << 18 { out.iter_mut().zip(bytes.chunks_exact(row_bytes)).for_each(one); }
        else { out.par_iter_mut().zip(bytes.par_chunks_exact(row_bytes)).with_min_len(16).for_each(one); }
        let t3 = Instant::now();
        let list = List::onto(out, List::nil());
        spent(|s| { s.scan.set(s.scan.get() + (t2 - t1).as_secs_f64()); s.product.set(s.product.get() + (t3 - t2).as_secs_f64()); s.convert.set(s.convert.get() + (t1 - t0).as_secs_f64() + t3.elapsed().as_secs_f64()); s.calls.set(s.calls.get() + 1); s.terms.set(s.terms.get() + left * cols); });
        Some(list)
    }
}

#[cfg(test)]
mod q8_test {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn same(a: &R<List<i64>>, b: &R<List<i64>>) -> bool { match (a, b) { (Ok(a), Ok(b)) => a.items() == b.items(), (Err(_), Err(_)) => true, _ => false } }

    /// Random 8-bit blocks, ordinary and wild: the patched function and the generated one give the same list,
    /// or both fail. Scales take every kind of half-precision bit pattern; inputs go past what the fast path takes.
    #[test]
    fn q8_products_equal_the_generated_code() {
        let mut seed = 0x452821e638d01377u64;
        let mut fast = 0;
        for round in 0..600 {
            let cols = [32u64, 64, 96, 32, 40, 16][round % 6];
            let left = 1 + rng(&mut seed) % 5;
            let start = [0u64, 2, 34, 7][round % 4];
            let short = if round % 17 == 0 { 3 } else { 0 };
            let wild = round % 5 == 0;
            let n = (start + left * (cols / 32 * 34)) as usize + 4 - short;
            let mut bytes: Vec<u8> = (0..n).map(|_| rng(&mut seed) as u8).collect();
            if !wild {
                // Ordinary scales: small positive half-precision numbers, as a quantised matrix has.
                for r in 0..(left * (cols / 32)) as usize {
                    let at = start as usize + r * 34;
                    if at + 1 < bytes.len() { let bits = (((2 + rng(&mut seed) % 9) as u16) << 10) | (rng(&mut seed) as u16 & 1023); bytes[at] = bits as u8; bytes[at + 1] = (bits >> 8) as u8; }
                }
            }
            let len = if round % 11 == 0 { cols + 1 } else if round % 13 == 0 { cols - 1 } else { cols };
            let shift = [43, 40, 38, 30, 2][round % 5];
            let x: Vec<i64> = (0..len).map(|_| (rng(&mut seed) as i64) >> shift).collect();
            let w = Bytes::lit(&bytes);
            if q8::rows(&w, cols, &list(&x), start, left).is_some() { fast += 1; }
            let (mine, theirs) = (ROWS(w.clone(), cols, list(&x), start, left), ROWS_generated(w, cols, list(&x), start, left));
            assert!(same(&mine, &theirs), "round {round}: cols {cols} left {left} start {start} x {x:?}\n mine {:?}\n theirs {:?}", mine.map(|l| l.items()).ok(), theirs.map(|l| l.items()).ok());
        }
        assert!(fast > 60, "the fast path answered only {fast} of 600");
        // Several inputs at once: each answer equals q8::rows for that input alone, whenever the batch answers.
        let mut many = 0;
        for round in 0..200 {
            let (cols, left) = ([32u64, 64, 96][round % 3], 1 + rng(&mut seed) % 6);
            let bytes: Vec<u8> = (0..left * (cols / 32 * 34) + 3).map(|i| if i % 34 == 1 { (2 + rng(&mut seed) % 9) as u8 } else { rng(&mut seed) as u8 }).collect();
            let w = Bytes::lit(&bytes);
            let shift = [43, 40, 38][round % 3];
            let xs: Vec<List<i64>> = (0..1 + round % 5).map(|_| list(&(0..cols).map(|_| (rng(&mut seed) as i64) >> shift).collect::<Vec<i64>>())).collect();
            if let Some(out) = q8::rows_many(&w, cols, &xs, 0, left) {
                many += 1;
                for (x, got) in xs.iter().zip(&out) { assert_eq!(Some(got.clone()), q8::rows(&w, cols, x, 0, left).map(|l| l.items()), "round {round}"); }
            }
        }
        assert!(many > 100, "the batch answered only {many} of 200");
        println!("q8 bridge: 600 random products equal; the fast path answered {fast}, the generated code the rest");
    }
}
