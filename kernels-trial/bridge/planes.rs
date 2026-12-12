
// ---- Added by CI after compute.rs: the same exact product from 16-bit pieces.
// ---- A BF16 weight has 8 significant bits, so the model's integer weight (value times 2^20, toward zero) is
// ---- either below 2^15 in size or has its low 8 bits zero. Every weight therefore splits exactly into two
// ---- 16-bit planes, W = A + 256 B, one of them zero. An input splits exactly into 11-bit limbs. The wide sum
// ---- is then a few 16-bit by 16-bit sums, which a processor does sixteen at a time, and the integers are the
// ---- same. Whatever does not fit these shapes goes to the wide kernel, as before.
mod planes {
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;
    use std::rc::Rc;

    pub struct Planes { a: Vec<i16>, b: Vec<i16> }

    struct Count { two: Cell<u64>, three: Cell<u64>, wide: Cell<u64> }
    impl Drop for Count {
        fn drop(&mut self) {
            println!("planes: {} products from 16-bit planes with two input limbs, {} with three, {} left to the wide kernel", self.two.get(), self.three.get(), self.wide.get());
        }
    }
    thread_local! {
        static MADE: RefCell<HashMap<(usize, usize), Option<Rc<Planes>>>> = RefCell::new(HashMap::new());
        static COUNT: Count = Count { two: Cell::new(0), three: Cell::new(0), wide: Cell::new(0) };
    }
    fn count(f: impl FnOnce(&Count)) { let _ = COUNT.try_with(|c| f(c)); }

    /// The two planes of a weight block, or nothing if some weight has another shape.
    pub fn split(weights: &[i32]) -> Option<Planes> {
        let mut a = Vec::with_capacity(weights.len());
        let mut b = Vec::with_capacity(weights.len());
        for &w in weights {
            let size = w.unsigned_abs();
            if size < 1 << 15 { a.push(w as i16); b.push(0); }
            else if size < 1 << 23 && w & 255 == 0 { a.push(0); b.push((w >> 8) as i16); }
            else { return None; }
        }
        Some(Planes { a, b })
    }

    /// The input as 11-bit limbs, lowest first: x = l0 + 2^11 l1 (+ 2^22 l2). The top limb carries the sign.
    pub fn limbs(input: &[i32]) -> Vec<Vec<i16>> {
        let largest = input.iter().map(|x| x.unsigned_abs()).max().unwrap_or(0);
        let n = if largest < 1 << 21 { 2 } else { 3 };
        (0..n).map(|l| input.iter().map(|&x| if l + 1 < n { ((x >> (11 * l)) & 2047) as i16 } else { (x >> (11 * l)) as i16 }).collect()).collect()
    }

    /// Two sums at once over one row of a plane: the row against each of two limbs. A product is below 2^26 in
    /// size and a pair of them below 2^27, so each pair is exact in 32 bits and is then added in 64.
    #[inline]
    fn dot2(p: &[i16], x0: &[i16], x1: &[i16]) -> (i64, i64) {
        let (mut s0, mut s1) = ([0i64; 8], [0i64; 8]);
        let n = p.len() / 16 * 16;
        for ((pc, c0), c1) in p[..n].chunks_exact(16).zip(x0[..n].chunks_exact(16)).zip(x1[..n].chunks_exact(16)) {
            for l in 0..8 {
                s0[l] += (pc[2 * l] as i32 * c0[2 * l] as i32 + pc[2 * l + 1] as i32 * c0[2 * l + 1] as i32) as i64;
                s1[l] += (pc[2 * l] as i32 * c1[2 * l] as i32 + pc[2 * l + 1] as i32 * c1[2 * l + 1] as i32) as i64;
            }
        }
        let (mut t0, mut t1) = (s0.iter().sum::<i64>(), s1.iter().sum::<i64>());
        for i in n..p.len() { t0 += p[i] as i64 * x0[i] as i64; t1 += p[i] as i64 * x1[i] as i64; }
        (t0, t1)
    }

    #[inline]
    fn dot1(p: &[i16], x: &[i16]) -> i64 {
        let mut s = [0i64; 8];
        let n = p.len() / 16 * 16;
        for (pc, c) in p[..n].chunks_exact(16).zip(x[..n].chunks_exact(16)) {
            for l in 0..8 { s[l] += (pc[2 * l] as i32 * c[2 * l] as i32 + pc[2 * l + 1] as i32 * c[2 * l + 1] as i32) as i64; }
        }
        let mut t = s.iter().sum::<i64>();
        for i in n..p.len() { t += p[i] as i64 * x[i] as i64; }
        t
    }

    /// One row's exact wide sum from its two planes and the input's limbs.
    #[inline]
    pub fn row(a: &[i16], b: &[i16], x: &[Vec<i16>]) -> i128 {
        let (a0, a1) = dot2(a, &x[0], &x[1]);
        let (b0, b1) = dot2(b, &x[0], &x[1]);
        let mut sum = (a0 as i128 + ((b0 as i128) << 8)) + ((a1 as i128 + ((b1 as i128) << 8)) << 11);
        if x.len() == 3 { sum += (dot1(a, &x[2]) as i128 + ((dot1(b, &x[2]) as i128) << 8)) << 22; }
        sum
    }

    /// For tests: the exact sum of one already split row.
    pub fn row_of(p: &Planes, x: &[Vec<i16>]) -> i128 { row(&p.a, &p.b, x) }

    pub fn product(weights: &[i32], cols: usize, largest_weight: i64, input: &[i32], out: &mut [i64], threads: usize) -> Result<(), ()> {
        let largest_input = input.iter().map(|x| (*x as i64).abs()).max().unwrap_or(0);
        let fits = (largest_weight as i128) * (largest_input as i128) * (cols as i128) <= i64::MAX as i128;
        let key = (weights.as_ptr() as usize, weights.len());
        let planes = if fits {
            let known = MADE.with(|m| m.borrow().get(&key).cloned());
            match known { Some(p) => p, None => { let p = split(weights).map(Rc::new); MADE.with(|m| m.borrow_mut().insert(key, p.clone())); p } }
        } else { None };
        let Some(planes) = planes else {
            count(|c| c.wide.set(c.wide.get() + 1));
            return super::wide::product(weights, cols, largest_weight, input, out, threads);
        };
        let x = limbs(input);
        count(|c| if x.len() == 2 { c.two.set(c.two.get() + 1) } else { c.three.set(c.three.get() + 1) });
        let threads = if weights.len() < 8 << 20 { 1 } else { threads.max(1) };
        let rows_each = out.len().div_ceil(threads).max(1);
        let (a, b, x) = (&planes.a[..], &planes.b[..], &x);
        std::thread::scope(|scope| {
            for ((part, pa), pb) in out.chunks_mut(rows_each).zip(a.chunks(rows_each * cols)).zip(b.chunks(rows_each * cols)) {
                scope.spawn(move || {
                    for ((o, ra), rb) in part.iter_mut().zip(pa.chunks_exact(cols)).zip(pb.chunks_exact(cols)) {
                        // The bound above keeps the true sum inside 64 bits, so this conversion cannot lose anything.
                        *o = (row(ra, rb, x) as i64) / (1i64 << 20);
                    }
                });
            }
        });
        Ok(())
    }
}

#[cfg(test)]
mod planes_test {
    use super::planes::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }

    /// Weights of every shape a BF16 value can give (8 significant bits at any shift below 2^23), inputs up to
    /// the whole 32-bit range: the plane sum equals the plain wide sum, bit for bit.
    #[test]
    fn plane_sums_equal_wide_sums() {
        let mut seed = 0x6a09e667f3bcc908u64;
        let mut cases = 0;
        for &cols in &[1usize, 2, 15, 16, 17, 64, 1000, 1024, 3072] {
            for &bits in &[8u32, 16, 21, 22, 26, 31] {
                let w: Vec<i32> = (0..cols * 3).map(|_| {
                    let m = (rng(&mut seed) % 256) as i32;
                    let shift = (rng(&mut seed) % 15) as u32;
                    let v = if rng(&mut seed) % 5 == 0 { m >> (rng(&mut seed) % 8) } else { m << shift };
                    if rng(&mut seed) & 1 == 0 { v } else { -v }
                }).collect();
                let x: Vec<i32> = (0..cols).map(|_| { let v = (rng(&mut seed) % (1u64 << bits)) as i64; (if rng(&mut seed) & 1 == 0 { v } else { -v }) as i32 }).collect();
                let p = split(&w).expect("every weight here has a BF16 shape");
                let l = limbs(&x);
                for r in 0..3 {
                    let want: i128 = w[r * cols..(r + 1) * cols].iter().zip(&x).map(|(a, b)| *a as i128 * *b as i128).sum();
                    let pw = split(&w[r * cols..(r + 1) * cols]).unwrap();
                    let _ = &p;
                    let got = row_of(&pw, &l);
                    assert_eq!(got, want, "cols {cols} bits {bits} row {r}");
                    cases += 1;
                }
            }
        }
        // The edges: the largest and smallest values each plane and each limb can hold.
        for &(w, x) in &[(32767, i32::MAX), (-32767, i32::MIN), (255 << 15, i32::MIN), (-(255 << 15), i32::MAX), (32768, -1), (-32768, 2047), (1, -2048), (0, 0)] {
            let got = row_of(&split(&[w]).unwrap(), &limbs(&[x]));
            assert_eq!(got, w as i128 * x as i128, "w {w} x {x}");
            cases += 1;
        }
        assert!(split(&[32769]).is_none() && split(&[1 << 23]).is_none(), "a weight of another shape is declined");
        println!("planes: {cases} row sums equal the wide sums");
    }
}
