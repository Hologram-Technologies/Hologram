
// ---- Added by inference-router/bridge/patch.py; everything above is LexLean's generated code, unchanged
// ---- except that the product function ROWS was renamed ROWS_generated and is still called whenever the
// ---- fast product cannot be shown to give the same answer.

#[path = "EXACT"]
mod exact;

/// The model's row products (Model.Forward::rowsAt). The exact fast product answers when the row is a plain
/// contiguous block of weights that fit; in every other case the generated code answers, as before.
pub fn ROWS(v0: Bytes, v1: u64, v2: List<i64>, v3: u64, v4: u64) -> R<List<i64>> {
    match bridge::rows(&v0, v1, &v2, v3, v4) {
        Some(list) => Ok(list),
        None => ROWS_generated(v0, v1, v2, v3, v4),
    }
}

mod bridge {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::time::Instant;
    use std::collections::HashMap;

    type Block = Option<Rc<(Vec<i32>, i64)>>;
    // Each entry keeps its bytes alive, so an address is never reused for other bytes while it is a key.
    // Measurement only (added in the engine session's copy): where the patched run spends its time.
    struct Spent { decode: Cell<f64>, product: Cell<f64>, convert: Cell<f64>, calls: Cell<u64>, terms: Cell<u64>, began: Instant }
    impl Drop for Spent {
        fn drop(&mut self) {
            println!("bridge time: {:.2} s reading weights once, {:.2} s in {} products ({:.2} billion multiply-adds, {:.2} a second), {:.2} s turning lists into slices and back, of {:.2} s on this thread",
                self.decode.get(), self.product.get(), self.calls.get(), self.terms.get() as f64 / 1e9, self.terms.get() as f64 / 1e9 / self.product.get().max(1e-9), self.convert.get(), self.began.elapsed().as_secs_f64());
        }
    }
    thread_local! { static SPENT: Spent = Spent { decode: Cell::new(0.0), product: Cell::new(0.0), convert: Cell::new(0.0), calls: Cell::new(0), terms: Cell::new(0), began: Instant::now() }; }
    fn spent(f: impl FnOnce(&Spent)) { let _ = SPENT.try_with(|s| f(s)); }
    thread_local! { static BLOCKS: RefCell<HashMap<(usize, u64, u64), (Rc<[u8]>, Block)>> = RefCell::new(HashMap::new()); }

    /// The weights of elements `start .. start + count` as the model reads them, or nothing if any does not fit.
    fn block(w: &Bytes, start: u64, count: u64) -> Block {
        let key = (Rc::as_ptr(&w.0) as *const u8 as usize, start, count);
        if let Some((_, known)) = BLOCKS.with(|b| b.borrow().get(&key).cloned()) { return known; }
        let t = Instant::now();
        let bytes = w.octets();
        let from = usize::try_from(start.checked_mul(2)?).ok()?;
        let to = from.checked_add(usize::try_from(count.checked_mul(2)?).ok()?)?;
        let made = bytes.get(from..to).and_then(|part| {
            let values: Option<Vec<i32>> = part.chunks_exact(2).map(|p| exact::weight_from_bf16(u16::from_le_bytes([p[0], p[1]]))).collect();
            values.map(|v| { let big = exact::largest(&v); Rc::new((v, big)) })
        });
        BLOCKS.with(|b| b.borrow_mut().insert(key, (w.0.clone(), made.clone())));
        spent(|s| s.decode.set(s.decode.get() + t.elapsed().as_secs_f64()));
        made
    }

    pub fn rows(w: &Bytes, cols: u64, x: &List<i64>, start: u64, left: u64) -> Option<List<i64>> {
        let t0 = Instant::now();
        let wide = x.items();
        if wide.is_empty() || left == 0 || wide.len() as u64 != cols { return None; }
        let input: Vec<i32> = wide.iter().map(|v| i32::try_from(*v).ok()).collect::<Option<_>>()?;
        let t1 = Instant::now();
        let weights = block(w, start, left.checked_mul(cols)?)?;
        let t2 = Instant::now();
        let mut out = vec![0i64; usize::try_from(left).ok()?];
        let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1);
        exact::product(&weights.0, cols as usize, weights.1, &input, &mut out, threads).ok()?;
        let t3 = Instant::now();
        let list = List::onto(out, List::nil());
        spent(|s| { s.product.set(s.product.get() + (t3 - t2).as_secs_f64()); s.convert.set(s.convert.get() + (t1 - t0).as_secs_f64() + t3.elapsed().as_secs_f64()); s.calls.set(s.calls.get() + 1); s.terms.set(s.terms.get() + left * cols); });
        Some(list)
    }
}

#[cfg(test)]
mod bridge_test {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn same(a: R<List<i64>>, b: R<List<i64>>) -> bool { match (a, b) { (Ok(a), Ok(b)) => a.items() == b.items(), (Err(_), Err(_)) => true, _ => false } }

    /// Every one of the 65,536 BF16 values: the fast reading equals the generated code's, or declines.
    #[test]
    fn every_weight_reads_as_the_generated_code_reads_it() {
        let mut fit = 0;
        for bits in 0..=u16::MAX {
            let generated = WEIGHT(Bytes::lit(&bits.to_le_bytes()), 0, 20);
            match exact::weight_from_bf16(bits) {
                Some(mine) => { fit += 1; assert!(matches!(generated, Ok(g) if g == i64::from(mine)), "bits {bits:#06x}: mine {mine}"); }
                // Declining is always safe (the generated code then answers), but a finite value that fits must be read.
                None => assert!(!matches!(generated, Ok(g) if i32::try_from(g).is_ok() && f32::from_bits(u32::from(bits) << 16).is_finite()), "bits {bits:#06x} declined though it fits"),
            }
        }
        println!("bridge: {fit} of 65536 BF16 values read by the fast path, all equal to the generated code");
    }

    /// Random products: the patched function and the generated one give the same list or both fail.
    #[test]
    fn products_equal_the_generated_code() {
        let mut seed = 0x243f6a8885a308d3u64;
        let mut fast = 0;
        for round in 0..400 {
            let cols = [1u64, 2, 3, 8, 31, 64][round % 6];
            let left = 1 + rng(&mut seed) % 9;
            let start = rng(&mut seed) % 5;
            let extra = rng(&mut seed) % 3;
            // Weights: mostly ordinary sizes, sometimes any bit pattern at all (huge, infinite, not a number).
            let wild = round % 7 == 0;
            let bytes: Vec<u8> = (0..(start + left * cols + extra) as usize).flat_map(|_| {
                let bits = if wild { rng(&mut seed) as u16 } else { let exp = 100 + (rng(&mut seed) % 30) as u16; ((rng(&mut seed) as u16 & 1) << 15) | (exp << 7) | (rng(&mut seed) as u16 & 0x7f) };
                bits.to_le_bytes()
            }).collect();
            // Inputs: ordinary, or as wide as i64 goes; sometimes the wrong length for the row.
            let n = if round % 11 == 0 { cols + 1 } else if round % 13 == 0 { cols.saturating_sub(1) } else { cols };
            let shift = [40, 44, 33, 20, 2][round % 5];
            let x: Vec<i64> = (0..n).map(|_| (rng(&mut seed) as i64) >> shift).collect();
            let w = Bytes::lit(&bytes);
            if bridge::rows(&w, cols, &list(&x), start, left).is_some() { fast += 1; }
            let (mine, theirs) = (ROWS(w.clone(), cols, list(&x), start, left), ROWS_generated(w, cols, list(&x), start, left));
            assert!(same(mine.clone(), theirs.clone()), "round {round}: cols {cols} left {left} start {start} x {x:?} bytes {bytes:?}\n mine {:?}\n theirs {:?}", mine.map(|l| l.items()).ok(), theirs.map(|l| l.items()).ok());
        }
        assert!(fast > 100, "the fast path answered only {fast} of 400");
        println!("bridge: 400 random products equal; the fast path answered {fast}, the generated code the rest");
    }

    /// Speed, not correctness: one attention-sized product each way.
    #[test]
    #[ignore]
    fn speed() {
        let mut seed = 5u64;
        for (rows, cols) in [(256u64, 1024u64), (1024, 1024), (1024, 3072)] {
            let bytes: Vec<u8> = (0..rows * cols).flat_map(|_| ((((rng(&mut seed) as u16) & 1) << 15) | ((110 + (rng(&mut seed) % 12) as u16) << 7) | (rng(&mut seed) as u16 & 0x7f)).to_le_bytes()).collect();
            let x: Vec<i64> = (0..cols).map(|_| (rng(&mut seed) as i64) >> 44).collect();
            let w = Bytes::lit(&bytes);
            let _ = ROWS(w.clone(), cols, list(&x), 0, rows);
            let t = std::time::Instant::now();
            let a = ROWS(w.clone(), cols, list(&x), 0, rows);
            let fast = t.elapsed().as_secs_f64();
            let (b, slow) = if rows <= 256 { let t = std::time::Instant::now(); let b = ROWS_generated(w, cols, list(&x), 0, rows); (Some(b), t.elapsed().as_secs_f64()) } else { (None, 0.0) };
            if let Some(b) = b { assert!(same(a, b)); println!("bridge speed {rows}x{cols}: generated {:.1} ms, patched {:.3} ms, {:.0} times", slow * 1e3, fast * 1e3, slow / fast); }
            else { println!("bridge speed {rows}x{cols}: patched {:.3} ms (weights already read)", fast * 1e3); }
        }
    }
}
