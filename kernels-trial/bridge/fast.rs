
// ---- Added by bridge/patch_q8.py: checked fast kernels for the hottest list functions of the 8-bit model. Each
// ---- wrapper below takes the name of one generated function, whose own code is kept as <name>_generated. A kernel
// ---- computes the same integer operations as its LexLean definition, on arrays instead of list cells, each one
// ---- checked; on any overflow it declines and the generated code answers, so every result is the generated one.
// ---- fast_test compares every kernel with its generated function on random inputs, ordinary and wild.

/// Number.Scaled::toInt: n's low `fuel` bits as a whole number.
pub fn TOINT(v0: u64, v1: u64) -> R<i64> {
    match fast::to_int(v0, v1) { Some(v) => Ok(v), None => TOINT_generated(v0, v1) }
}

/// Kernel.Attention::addVectors.
pub fn ADDV(v0: List<i64>, v1: List<i64>) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::add_vectors(&fast::items_of(&v0), fast::items_of(&v1)).map(fast::list_of);
    fast::count(0, t, made.is_some());
    match made { Some(l) => Ok(l), None => ADDV_generated(v0, v1) }
}

/// Kernel.Layer::multiplyEach.
pub fn MULV(v0: List<i64>, v1: List<i64>) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::multiply_each(&fast::items_of(&v0), &fast::items_of(&v1)).map(fast::list_of);
    fast::count(1, t, made.is_some());
    match made { Some(l) => Ok(l), None => MULV_generated(v0, v1) }
}

/// Kernel.Activation::siluEach.
pub fn SILUV(v0: List<i64>) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::items_of(&v0).iter().map(|&x| fast::silu(x)).collect::<Option<Vec<i64>>>().map(fast::list_of);
    fast::count(2, t, made.is_some());
    match made { Some(l) => Ok(l), None => SILUV_generated(v0) }
}

/// Kernel.Rope::joined: one list after the other. Nothing in it can fail.
pub fn JOINED(v0: List<i64>, v1: List<i64>) -> List<i64> {
    let t = fast::now();
    let mut a = fast::items_of(&v0);
    if a.is_empty() { return v1; }
    let made = match &v1.0 { Repr::Nil => fast::list_of(a), _ => { let tail = fast::items_of(&v1); a.extend(tail); fast::list_of(a) } };
    fast::count(3, t, true);
    made
}

/// Kernel.Attention::attend: scores, softmax and the weighted sum of values for one head.
pub fn ATTEND(v0: List<i64>, v1: List<List<i64>>, v2: List<List<i64>>, v3: i64) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::attend(&fast::stored(&v0), &fast::stored_rows(&v1), &fast::stored_rows(&v2), v3).map(fast::list_of);
    fast::count(4, t, made.is_some());
    match made { Some(l) => Ok(l), None => ATTEND_generated(v0, v1, v2, v3) }
}

/// Quant.Forward::normed: root mean square, then each value scaled by it and by its gain.
pub fn NORMED(v0: List<i64>, v1: List<i64>, v2: i64) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::normed(&fast::items_of(&v0), &fast::items_of(&v1), v2).map(fast::list_of);
    fast::count(5, t, made.is_some());
    match made { Some(l) => Ok(l), None => NORMED_generated(v0, v1, v2) }
}

/// Kernel.BlockDot::floatsAt (the norm gains): the same bytes give the same list, so each answer of the generated
/// code is kept with the bytes it was read from and given again.
pub fn FLOATS(v0: Bytes, v1: u64, v2: u64) -> R<List<i64>> {
    let t = fast::now();
    let key = (Rc::as_ptr(&v0.0) as *const u8 as usize, v0.0.len(), v1, v2);
    if let Some(l) = fast::FLOATS_SEEN.with(|m| m.borrow().get(&key).map(|e| e.1.clone())) { fast::count(6, t, true); return Ok(l); }
    let made = FLOATS_generated(v0.clone(), v1, v2)?;
    fast::FLOATS_SEEN.with(|m| m.borrow_mut().insert(key, (v0.0.clone(), made.clone())));
    fast::count(6, t, false);
    Ok(made)
}

/// Kernel.Rope::rope: one head's two halves turned by the position's angles.
pub fn ROPE(v0: List<i64>, v1: List<i64>, v2: i64, v3: i64, v4: i64) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::rope(&fast::items_of(&v0), &fast::items_of(&v1), v2, v3, v4).map(fast::list_of);
    fast::count(7, t, made.is_some());
    match made { Some(l) => Ok(l), None => ROPE_generated(v0, v1, v2, v3, v4) }
}

// ---- prepHeads begins (left out where the function is not found)
/// Quant.Forward::prepHeads: each head's slice normed and turned by the position's angles, heads one after another.
pub fn PREP(v0: List<i64>, v1: u64, v2: u64, v3: List<i64>, v4: i64, v5: i64, v6: i64, v7: i64) -> R<List<i64>> {
    let t = fast::now();
    let made = fast::prep_heads(&fast::items_of(&v0), v1, v2, &fast::items_of(&v3), v4, v5, v6, v7).map(fast::list_of);
    fast::count(8, t, made.is_some());
    match made { Some(l) => Ok(l), None => PREP_generated(v0, v1, v2, v3, v4, v5, v6, v7) }
}
#[cfg(test)]
mod prep_test {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn lists(v: &[Vec<i64>]) -> List<List<i64>> { v.iter().rev().fold(List::nil(), |l, x| List::cons(list(x), l)) }
    fn vector(seed: &mut u64, len: usize, shift: u32) -> Vec<i64> { (0..len).map(|_| (rng(seed) as i64) >> shift).collect() }
    #[test]
    fn prep_heads_equal_the_generated_code() {
        let mut seed = 0x452821e638d01377u64;
        let mut answered = 0;
        for round in 0..600 {
            let head = [8u64, 4, 6, 0, 3][round % 5];
            let left = [1u64, 2, 3, 0][(round / 5) % 4];
            let len = (head * left) as usize + [0usize, 0, 3, 1][round % 4];
            let shift = [40u32, 44, 50, 2][(round / 3) % 4];
            let v = vector(&mut seed, len, shift);
            let gains = vector(&mut seed, head as usize + (round % 9 == 0) as usize, 46);
            let (eps, position, width, spread) = ([1i64, 64, 0][round % 3], [0i64, 5, 300][(round / 2) % 3], [8i64, 4, 1, 0][round % 4], [29668583012i64, 1 << 20][round % 2]);
            let mine = PREP(list(&v), left, head, list(&gains), eps, position, width, spread);
            let theirs = PREP_generated(list(&v), left, head, list(&gains), eps, position, width, spread);
            match (&mine, &theirs) { (Ok(a), Ok(b)) => { assert_eq!(a.items(), b.items(), "round {round}"); answered += 1; } (Err(_), Err(_)) => {} _ => panic!("round {round}: one failed") }
        }
        assert!(answered > 200, "prepHeads answered only {answered}");
        println!("fast bridge: prepHeads equal on 600 random rounds ({answered} answered)");
    }
}
// ---- prepHeads ends

// ---- headsOutC begins (left out of crates without Quant.Batch)
/// Quant.Batch::headsOutC: every head's attention for a run of positions, each position seeing the run's earlier
/// positions and the cache. The cache is read where it lies: no number of it is copied.
pub fn HEADSC(v0: List<List<i64>>, v1: List<List<i64>>, v2: List<List<i64>>, v3: u64, v4: u64, v5: u64, v6: i64, v7: List<List<List<i64>>>, v8: List<List<List<i64>>>) -> R<List<List<i64>>> {
    let t = fast::now();
    let keys: Vec<_> = fast::refs_of(&v7).into_iter().map(fast::stored_rows).collect();
    let values: Vec<_> = fast::refs_of(&v8).into_iter().map(fast::stored_rows).collect();
    let made = fast::heads_out(&fast::stored_rows(&v0), &fast::stored_rows(&v1), &fast::stored_rows(&v2), v3, v4, v5, v6, &keys, &values)
        .map(|rows| List::onto(rows.into_iter().map(fast::list_of).collect(), List::nil()));
    fast::count(9, t, made.is_some());
    match made { Some(l) => Ok(l), None => HEADSC_generated(v0, v1, v2, v3, v4, v5, v6, v7, v8) }
}
#[cfg(test)]
mod heads_test {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    /// The same list as cells over a run: its tail is held by another list when the rest is put before it.
    fn celled(v: &[i64]) -> List<i64> { let (front, back) = v.split_at(v.len() / 2); let tail = list(back); let held = tail.clone(); let l = front.iter().rev().fold(tail, |l, &x| List::cons(x, l)); drop(held); l }
    fn lists(v: &[Vec<i64>]) -> List<List<i64>> { v.iter().enumerate().rev().fold(List::nil(), |l, (i, x)| List::cons([list, celled][i % 2](x), l)) }
    fn vector(seed: &mut u64, len: usize, shift: u32) -> Vec<i64> { (0..len).map(|_| (rng(seed) as i64) >> shift).collect() }
    #[test]
    fn a_run_is_read_where_it_lies() {
        let (run, cells) = (list(&[1, 2, 3, 4]), celled(&[1, 2, 3, 4]));
        assert!(matches!(fast::stored(&run), std::borrow::Cow::Borrowed(_)) && matches!(fast::stored(&cells), std::borrow::Cow::Owned(_)));
        assert_eq!([&fast::stored(&run)[..], &fast::stored(&cells)[..]], [&[4, 3, 2, 1][..]; 2]);
        // What the model puts in the cache is a slice of a row (Quant.Batch::pushedHeads): each is one run, as here.
        println!("fast bridge: a run is borrowed, a list of cells is copied");
    }
    #[test]
    fn heads_out_equals_the_generated_code() {
        let mut seed = 0xbe5466cf34e90c6cu64;
        let mut answered = 0;
        for round in 0..300 {
            let head = [4u64, 2, 3][round % 3];
            let left = [2u64, 4, 1, 0][(round / 3) % 4];
            let group = [2u64, 1, 4, 0][(round / 2) % 4];
            let n = [3usize, 1, 0, 2][round % 4];
            let width = (head * left) as usize;
            let shift = [44u32, 50, 3][round % 3];
            let qs: Vec<Vec<i64>> = (0..n).map(|_| vector(&mut seed, width, shift)).collect();
            let ks: Vec<Vec<i64>> = (0..n + (round % 7 == 0) as usize).map(|_| vector(&mut seed, width, shift)).collect();
            let vs: Vec<Vec<i64>> = (0..n).map(|_| vector(&mut seed, width, shift)).collect();
            let kv = (left / group.max(1)).max(1) as usize + (round % 5 == 0) as usize;
            let cached = [2usize, 0, 1][round % 3];
            let keys: Vec<Vec<Vec<i64>>> = (0..kv).map(|_| (0..cached).map(|_| vector(&mut seed, head as usize, shift)).collect()).collect();
            let values: Vec<Vec<Vec<i64>>> = (0..kv - (round % 11 == 0 && kv > 1) as usize).map(|_| (0..cached).map(|_| vector(&mut seed, head as usize, shift)).collect()).collect();
            let deep = |c: &[Vec<Vec<i64>>]| -> List<List<List<i64>>> { c.iter().rev().fold(List::nil(), |l, x| List::cons(lists(x), l)) };
            let scale = [5793i64, 1 << 40][round % 2];
            let mine = HEADSC(lists(&qs), lists(&ks), lists(&vs), left, group, head, scale, deep(&keys), deep(&values));
            let theirs = HEADSC_generated(lists(&qs), lists(&ks), lists(&vs), left, group, head, scale, deep(&keys), deep(&values));
            let flat = |l: &List<List<i64>>| -> Vec<Vec<i64>> { l.items().iter().map(|x| x.items()).collect() };
            match (&mine, &theirs) { (Ok(a), Ok(b)) => { assert_eq!(flat(a), flat(b), "round {round}"); if n > 0 && left > 0 { answered += 1; } } (Err(_), Err(_)) => {} _ => panic!("round {round}: one failed") }
        }
        assert!(answered > 80, "headsOutC answered only {answered}");
        println!("fast bridge: headsOutC equal on 300 random rounds ({answered} answered)");
    }
}
// ---- headsOutC ends

mod fast {
    use super::*;
    #[cfg(any(not(target_arch = "wasm32"), threads))]
    use rayon::prelude::*;
    use std::borrow::Cow;
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;
    use std::time::Instant;

    const NAMES: [&str; 10] = ["addVectors", "multiplyEach", "siluEach", "joined", "attend", "normed", "floatsAt (kept)", "rope", "prepHeads", "headsOutC"];
    struct Tally { calls: [Cell<u64>; 10], declined: [Cell<u64>; 10], secs: [Cell<f64>; 10] }
    impl Tally {
        fn line(&self) -> String {
            (0..10).map(|i| format!("{} {} calls {:.2} s{}", NAMES[i], self.calls[i].get(), self.secs[i].get(), if self.declined[i].get() > 0 { format!(" ({} to the generated code)", self.declined[i].get()) } else { String::new() })).collect::<Vec<_>>().join(", ")
        }
    }
    impl Drop for Tally { fn drop(&mut self) { if self.calls.iter().any(|c| c.get() > 0) { println!("fast kernels: {}", self.line()); } } }
    thread_local! {
        static TALLY: Tally = Tally { calls: Default::default(), declined: Default::default(), secs: Default::default() };
        pub static FLOATS_SEEN: RefCell<HashMap<(usize, usize, u64, u64), (Rc<[u8]>, List<i64>)>> = RefCell::new(HashMap::new());
    }
    pub fn now() -> Instant { Instant::now() }
    /// For floatsAt, `answered` means the kept list was given again.
    pub fn count(i: usize, began: Instant, answered: bool) {
        let _ = TALLY.try_with(|t| { t.calls[i].set(t.calls[i].get() + 1); t.secs[i].set(t.secs[i].get() + began.elapsed().as_secs_f64()); if !answered { t.declined[i].set(t.declined[i].get() + 1); } });
    }
    /// The same line the thread prints when it ends, on demand.
    pub fn summary() { let _ = TALLY.try_with(|t| println!("fast kernels: {}", t.line())); }

    /// A list where it lies: the heads of its cells, first to last, then its run as stored, last item first. Like
    /// everything below it walks without the work counter (the generated code's own walk ticks it per item).
    fn parts<T>(l: &List<T>) -> (Vec<&T>, &[T]) {
        let mut heads = Vec::new();
        let mut cursor = l;
        loop {
            match &cursor.0 {
                Repr::Cell(cell) => { heads.push(&cell.head); cursor = &cell.tail; }
                Repr::Run { buffer, len } => return (heads, &buffer[..*len]),
                Repr::Nil => return (heads, &[]),
            }
        }
    }
    /// A list's items, first to last, copied.
    pub fn items_of<T: Clone>(l: &List<T>) -> Vec<T> {
        let (heads, run) = parts(l);
        heads.into_iter().chain(run.iter().rev()).cloned().collect()
    }
    /// A list's items, first to last, borrowed.
    pub fn refs_of<T>(l: &List<T>) -> Vec<&T> {
        let (heads, run) = parts(l);
        heads.into_iter().chain(run.iter().rev()).collect()
    }
    /// A list's items last first, the order a run keeps them in: a list that is one run is borrowed, not copied.
    pub fn stored(l: &List<i64>) -> Cow<'_, [i64]> {
        let (heads, run) = parts(l);
        if heads.is_empty() { return Cow::Borrowed(run); }
        Cow::Owned(run.iter().chain(heads.into_iter().rev()).copied().collect())
    }
    /// The rows first to last, each as `stored`.
    pub fn stored_rows(l: &List<List<i64>>) -> Vec<Cow<'_, [i64]>> { refs_of(l).into_iter().map(stored).collect() }
    /// A list of these items in one run of memory (a run keeps its items last first).
    pub fn list_of(mut v: Vec<i64>) -> List<i64> {
        if v.is_empty() { return List::nil(); }
        v.reverse();
        let len = v.len();
        List(Repr::Run { buffer: Rc::new(v), len })
    }

    // The prims as the generated code has them, each checked: None where it gives Err(Overflow).
    #[inline] fn mul(a: i64, b: i64) -> Option<i64> { a.checked_mul(b) }
    #[inline] fn minus(a: i64, b: i64) -> Option<i64> { a.checked_sub(b) }
    /// Number.Scaled::plus a b = a - (-b).
    #[inline] fn plus(a: i64, b: i64) -> Option<i64> { a.checked_sub(b.checked_neg()?) }
    /// Kernel.Norm::divide: the quotient truncated toward zero, 0 for a divisor of 0.
    #[inline] fn div(a: i64, b: i64) -> Option<i64> { if b == 0 { Some(0) } else { a.checked_div(b) } }

    /// Number.Scaled::toInt n fuel = 2 * toInt (n / 2) (fuel - 1) + n % 2, 0 at no fuel: n's low fuel bits.
    pub fn to_int(n: u64, fuel: u64) -> Option<i64> {
        if fuel > 128 { return None; }
        let m = if fuel >= 64 { n } else { n & ((1u64 << fuel) - 1) };
        i64::try_from(m).ok()
    }

    /// Kernel.Attention::addVectors: sums where both have an item, then the longer one's rest.
    pub fn add_vectors(a: &[i64], mut b: Vec<i64>) -> Option<Vec<i64>> {
        let n = a.len().min(b.len());
        for j in 0..n { b[j] = plus(a[j], b[j])?; }
        if a.len() > n { b.extend_from_slice(&a[n..]); }
        Some(b)
    }

    /// Kernel.Layer::multiplyEach.
    pub fn multiply_each(a: &[i64], b: &[i64]) -> Option<Vec<i64>> {
        a.iter().zip(b).map(|(&x, &y)| div(mul(x, y)?, 65536)).collect()
    }

    /// Kernel.Softmax::step, series, halved and expNeg.
    fn step(r: i64, inner: i64, k: i64) -> Option<i64> { minus(65536, div(div(mul(r, inner)?, 65536)?, k)?) }
    fn series(r: i64) -> Option<i64> { let mut v = 65536; for k in [6, 5, 4, 3, 2, 1] { v = step(r, v, k)?; } Some(v) }
    fn halved(mut v: i64, mut n: i64) -> Option<i64> {
        for _ in 0..24 { if n < 1 { return Some(v); } v = div(v, 2)?; n = minus(n, 1)?; }
        Some(0)
    }
    pub fn exp_neg(t: i64) -> Option<i64> {
        let s = series(minus(t, mul(div(t, 45426)?, 45426)?)?)?;
        halved(s, div(t, 45426)?)
    }

    /// Kernel.Activation::sigmoid and silu.
    fn sigmoid(x: i64) -> Option<i64> {
        if x < 0 {
            let top = mul(exp_neg(x.checked_neg()?)?, 65536)?;
            div(top, plus(65536, exp_neg(x.checked_neg()?)?)?)
        } else {
            div(4294967296, plus(65536, exp_neg(x)?)?)
        }
    }
    pub fn silu(x: i64) -> Option<i64> { div(mul(x, sigmoid(x)?)?, 65536) }

    /// Kernel.Attention::dot of two vectors given last item first: the products of the items both have, summed from the
    /// last (a right fold), which is the order they lie in.
    fn dot(a: &[i64], b: &[i64]) -> Option<i64> {
        let n = a.len().min(b.len());
        let mut acc = 0i64;
        for (&x, &y) in a[a.len() - n..].iter().zip(&b[b.len() - n..]) { acc = plus(mul(x, y)?, acc)?; }
        Some(acc)
    }

    /// Kernel.Softmax::softmax.
    fn softmax(x: &[i64]) -> Option<Vec<i64>> {
        if x.is_empty() { return Some(Vec::new()); }
        let mut top = x[0];
        for &v in &x[1..] { if top < v { top = v; } }
        let w = x.iter().map(|&v| exp_neg(minus(top, v)?)).collect::<Option<Vec<i64>>>()?;
        let mut sum = 0i64;
        for &v in &w { sum = plus(sum, v)?; }
        w.iter().map(|&v| div(mul(v, 65536)?, sum)).collect()
    }

    /// Kernel.Attention::attend = mix (softmax (scoresOf q keys scale)) values. The query and every key and value are given
    /// last item first (`stored`); the answer is first to last.
    pub fn attend<K: AsRef<[i64]>, V: AsRef<[i64]>>(q: &[i64], keys: &[K], values: &[V], scale: i64) -> Option<Vec<i64>> {
        let scores = keys.iter().map(|k| div(mul(div(dot(q, k.as_ref())?, 65536)?, scale)?, 65536)).collect::<Option<Vec<i64>>>()?;
        let w = softmax(&scores)?;
        // mix: each value scaled by its share, then added from the last pair back (a right fold of addVectors):
        // item j of the sum is s[0][j] + (s[1][j] + (... + s[m-1][j])), formed in that order, and a longer value
        // passes its rest on unchanged.
        let m = w.len().min(values.len());
        let mut acc: Vec<i64> = Vec::new();
        for i in (0..m).rev() {
            for (j, &x) in values[i].as_ref().iter().rev().enumerate() {
                let s = div(mul(x, w[i])?, 65536)?;
                if j < acc.len() { acc[j] = plus(s, acc[j])?; } else { acc.push(s); }
            }
        }
        Some(acc)
    }

    /// Kernel.Norm::squareRoot n = rootBits n 0 31: the largest r below 2^31 with r * r <= n, bit by bit.
    fn square_root(n: i64) -> Option<i64> {
        let mut r = 0i64;
        for j in (0..31u32).rev() {
            let c = plus(r, 1i64 << j)?;
            if n < mul(c, c)? { } else { r = c; }
        }
        Some(r)
    }

    /// Quant.Forward::normed x gains eps = scaledBy x (rootOf x eps) gains.
    pub fn normed(x: &[i64], gains: &[i64], eps: i64) -> Option<Vec<i64>> {
        let mut squares = 0i64;
        for &v in x { let t = div(v, 16)?; squares = plus(squares, mul(t, t)?)?; }
        let mut count = 0i64;
        for _ in x { count = plus(count, 1)?; }
        let root = square_root(plus(div(squares, count)?, eps)?)?;
        x.iter().zip(gains).map(|(&v, &g)| div(mul(div(mul(v, 4096)?, root)?, g)?, 65536)).collect()
    }

    /// Quant.Forward::take and drop on a slice.
    fn take(n: u64, x: &[i64]) -> &[i64] { &x[..(n.min(x.len() as u64) as usize)] }
    fn drop(n: u64, x: &[i64]) -> &[i64] { &x[(n.min(x.len() as u64) as usize)..] }

    /// Quant.Forward::prepHeads v left headDim gains eps position width spread.
    pub fn prep_heads(v: &[i64], left: u64, head: u64, gains: &[i64], eps: i64, position: i64, width: i64, spread: i64) -> Option<Vec<i64>> {
        if left > 4096 { return None; }
        let mut out = Vec::with_capacity(v.len());
        let mut rest = v;
        for _ in 0..left {
            let h = normed(take(head, rest), gains, eps)?;
            out.extend(rope(take(head / 2, &h), drop(head / 2, &h), position, width, spread)?);
            rest = drop(head, rest);
        }
        Some(out)
    }

    /// Quant.Batch::headsOutC qs ks vs left group headDim scale keys values: for each position i and head h (group
    /// g = h / group), attend with the query's slice h, the keys' slices g of positions i down to 0, then the cache's
    /// keys of head g; the heads' answers joined in order for each position. Every vector is given as `stored`.
    pub fn heads_out<'a>(qs: &'a [Cow<'a, [i64]>], ks: &'a [Cow<'a, [i64]>], vs: &'a [Cow<'a, [i64]>], left: u64, group: u64, head: u64, scale: i64, keys: &'a [Vec<Cow<'a, [i64]>>], values: &'a [Vec<Cow<'a, [i64]>>]) -> Option<Vec<Vec<i64>>> {
        if group == 0 || left > 4096 || head > 1 << 20 { return None; }
        if left == 0 { return Some(Vec::new()); }
        let n = qs.len().min(ks.len()).min(vs.len());
        // Quant.Forward::take head (drop skip x) of a vector stored last item first: what is left before the skipped end.
        let slice = |x: &'a [i64], skip: u64| -> &'a [i64] { let rest = &x[..x.len() - take(skip, x).len()]; &rest[rest.len() - take(head, rest).len()..] };
        let groups = ((left - 1) / group + 1) as usize;
        // For each group: its slices of the run, newest first, then the cache's entries, all borrowed in place;
        // position i sees the tail from n - 1 - i.
        let seen = |all: &'a [Cow<'a, [i64]>], cache: &'a [Vec<Cow<'a, [i64]>>], g: usize| -> Vec<&'a [i64]> {
            let mut v: Vec<&[i64]> = (0..n).rev().map(|i| slice(&all[i], g as u64 * head)).collect();
            if let Some(c) = cache.get(g) { v.extend(c.iter().map(|e| &e[..])); }
            v
        };
        let gk: Vec<Vec<&[i64]>> = (0..groups).map(|g| seen(ks, keys, g)).collect();
        let gv: Vec<Vec<&[i64]>> = (0..groups).map(|g| seen(vs, values, g)).collect();
        // One head's answers for every position; heads run side by side where there are threads.
        let one = |h: u64| -> Option<Vec<Vec<i64>>> {
            let g = (h / group) as usize;
            (0..n).map(|i| attend(slice(&qs[i], h * head), &gk[g][n - 1 - i..], &gv[g][n - 1 - i..], scale)).collect()
        };
        #[cfg(all(target_arch = "wasm32", not(threads)))]
        let by_head: Option<Vec<Vec<Vec<i64>>>> = (0..left).map(one).collect();
        #[cfg(any(not(target_arch = "wasm32"), threads))]
        let by_head: Option<Vec<Vec<Vec<i64>>>> = (0..left).into_par_iter().map(one).collect();
        let by_head = by_head?;
        Some((0..n).map(|i| by_head.iter().flat_map(|a| a[i].iter().copied()).collect()).collect())
    }

    // Kernel.Rope: sine and cosine of a turn by short series, angles by a fine exponential, all at 2^16 or 2^30.
    fn squared(t: i64) -> Option<i64> { div(mul(t, t)?, 65536) }
    fn sine_near(t: i64) -> Option<i64> {
        let s = squared(t)?;
        div(mul(t, step(s, step(s, step(s, step(s, 65536, 72)?, 42)?, 20)?, 6)?)?, 65536)
    }
    fn cosine_near(t: i64) -> Option<i64> { let s = squared(t)?; step(s, step(s, step(s, step(s, 65536, 56)?, 30)?, 12)?, 2) }
    fn sine_of_turn(r: i64) -> Option<i64> {
        if r < 102944 { sine_near(r) } else if r < 308831 { sine_near(minus(205887, r)?) } else { sine_near(minus(r, 411775)?) }
    }
    fn cosine_of_turn(r: i64) -> Option<i64> {
        if r < 102944 { cosine_near(r) } else if r < 308831 { cosine_near(minus(205887, r)?)?.checked_neg() } else { cosine_near(minus(r, 411775)?) }
    }
    fn fine_step(r: i64, inner: i64, k: i64) -> Option<i64> { minus(1073741824, div(div(mul(r, inner)?, 1073741824)?, k)?) }
    fn exp_neg_fine(t: i64) -> Option<i64> {
        let r = minus(t, mul(div(t, 744261118)?, 744261118)?)?;
        let mut v = 1073741824;
        for k in [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] { v = fine_step(r, v, k)?; }
        halved(v, div(t, 744261118)?)
    }
    fn reduced(a: i64) -> Option<i64> { div(minus(a, mul(div(a, 6746518852)?, 6746518852)?)?, 16384) }
    /// Kernel.Rope::rope lo hi position d spread = joined (rotatedLow ...) (rotatedHigh ...), j counting from 0.
    pub fn rope(lo: &[i64], hi: &[i64], position: i64, d: i64, spread: i64) -> Option<Vec<i64>> {
        let n = lo.len().min(hi.len());
        let mut turns = Vec::with_capacity(n);
        let mut j = 0i64;
        for _ in 0..n {
            let angle = mul(position, exp_neg_fine(div(mul(spread, j)?, d)?)?)?;
            let r = reduced(angle)?;
            turns.push((cosine_of_turn(r)?, sine_of_turn(r)?));
            j = plus(j, 1)?;
        }
        let mut out = Vec::with_capacity(2 * n);
        for i in 0..n { out.push(div(minus(mul(lo[i], turns[i].0)?, mul(hi[i], turns[i].1)?)?, 65536)?); }
        for i in 0..n { out.push(div(plus(mul(hi[i], turns[i].0)?, mul(lo[i], turns[i].1)?)?, 65536)?); }
        Some(out)
    }
}

#[cfg(test)]
mod fast_test {
    use super::*;
    fn rng(seed: &mut u64) -> u64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; *seed }
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn lists(v: &[Vec<i64>]) -> List<List<i64>> { v.iter().rev().fold(List::nil(), |l, x| List::cons(list(x), l)) }
    fn same(a: &R<List<i64>>, b: &R<List<i64>>) -> bool { match (a, b) { (Ok(a), Ok(b)) => a.items() == b.items(), (Err(_), Err(_)) => true, _ => false } }
    /// Numbers of many sizes: mostly what the model carries (below 2^24), sometimes near the edges of i64.
    fn number(seed: &mut u64, round: usize) -> i64 {
        let r = rng(seed);
        match round % 7 { 0 => [i64::MIN, i64::MAX, -1, 0, 1, i64::MIN + 1][(r % 6) as usize], 1 => (r as i64) >> (r % 64), _ => (r as i64) >> (40 + r % 20) }
    }
    fn vector(seed: &mut u64, round: usize, len: usize) -> Vec<i64> { (0..len).map(|_| number(seed, round)).collect() }

    /// Every kernel against its generated function: the same list, or both fail.
    #[test]
    fn fast_kernels_equal_the_generated_code() {
        let mut seed = 0x243f6a8885a308d3u64;
        let mut answered = [0u32; 6];
        for round in 0..3000 {
            let n = [1usize, 3, 8, 16, 128, 0][round % 6];
            let a = vector(&mut seed, round, n);
            let b = vector(&mut seed, round + 3, if round % 9 == 0 { n + 2 } else if round % 10 == 0 { n.saturating_sub(1) } else { n });
            let x = number(&mut seed, round);
            let (fuel, big) = ([64u64, 0, 1, 63, 65, 20][round % 6], rng(&mut seed) >> (rng(&mut seed) % 64));
            assert_eq!(TOINT(big, fuel), TOINT_generated(big, fuel), "toInt {big} {fuel}");
            let checks: [(R<List<i64>>, R<List<i64>>, &str); 4] = [
                (ADDV(list(&a), list(&b)), ADDV_generated(list(&a), list(&b)), "addVectors"),
                (MULV(list(&a), list(&b)), MULV_generated(list(&a), list(&b)), "multiplyEach"),
                (SILUV(list(&a)), SILUV_generated(list(&a)), "siluEach"),
                (NORMED(list(&a), list(&b), x.rem_euclid(1 << 20)), NORMED_generated(list(&a), list(&b), x.rem_euclid(1 << 20)), "normed"),
            ];
            for (i, (mine, theirs, what)) in checks.iter().enumerate() {
                assert!(same(mine, theirs), "round {round} {what}: a {a:?} b {b:?}\n mine {:?}\n theirs {:?}", mine.as_ref().map(|l| l.items()).ok(), theirs.as_ref().map(|l| l.items()).ok());
                if theirs.is_ok() { answered[i] += 1; }
            }
            assert_eq!(JOINED(list(&a), list(&b)).items(), JOINED_generated(list(&a), list(&b)).items(), "joined");
            let positions = [1usize, 2, 5, 0, 9][round % 5];
            // Now and then a key longer or shorter than the query: only the items both have are multiplied.
            let keys: Vec<Vec<i64>> = (0..positions).map(|p| vector(&mut seed, round + p, [n, n + 1, n.saturating_sub(1), n][(round % 13 == p) as usize + 2 * (round % 11 == p) as usize])).collect();
            let values: Vec<Vec<i64>> = (0..positions + if round % 11 == 0 { 1 } else { 0 }).map(|p| vector(&mut seed, round + 2 * p, if round % 17 == 0 && p == 0 { n + 3 } else { n })).collect();
            let scale = [5793i64, 0, -3, 1 << 40][round % 4];
            let (mine, theirs) = (ATTEND(list(&a), lists(&keys), lists(&values), scale), ATTEND_generated(list(&a), lists(&keys), lists(&values), scale));
            assert!(same(&mine, &theirs), "round {round} attend: q {a:?} keys {keys:?} values {values:?} scale {scale}\n mine {:?}\n theirs {:?}", mine.as_ref().map(|l| l.items()).ok(), theirs.as_ref().map(|l| l.items()).ok());
            if theirs.is_ok() { answered[4] += 1; }
            let position = [0i64, 1, 7, 4095, -2, 1 << 30][round % 6];
            let (d, spread) = ([64i64, 1, 0, 128][round % 4], [29668583012i64, 1 << 20, 0, 1 << 50][(round / 4) % 4]);
            let (mine, theirs) = (ROPE(list(&a), list(&b), position, d, spread), ROPE_generated(list(&a), list(&b), position, d, spread));
            assert!(same(&mine, &theirs), "round {round} rope: lo {a:?} hi {b:?} position {position} d {d} spread {spread}\n mine {:?}\n theirs {:?}", mine.as_ref().map(|l| l.items()).ok(), theirs.as_ref().map(|l| l.items()).ok());
            if theirs.is_ok() { answered[5] += 1; }
        }
        // The kept gains: the same list as the generated code, the first time and the second.
        // Single-precision bit patterns of gains (exponent fields 100 to 139, either sign), some bytes random.
        let mut bytes: Vec<u8> = Vec::new();
        for i in 0..1024u64 {
            let r = rng(&mut seed);
            let bits = if i % 97 == 0 { r as u32 } else { ((r >> 40) as u32 & 0x8000_0000) | ((100 + (r % 40) as u32) << 23) | (r >> 8) as u32 & 0x7f_ffff };
            bytes.extend_from_slice(&bits.to_le_bytes());
        }
        let w = Bytes::lit(&bytes);
        let mut kept = 0;
        for (at, n) in [(0u64, 16u64), (5, 90), (1000, 24), (1020, 10), (2, 1)] {
            for _ in 0..2 {
                let (mine, theirs) = (FLOATS(w.clone(), at, n), FLOATS_generated(w.clone(), at, n));
                assert!(same(&mine, &theirs), "floatsAt {at} {n}");
                if theirs.is_ok() { kept += 1; }
            }
        }
        assert!(kept >= 6, "floatsAt answered only {kept} of 10");
        assert!(answered.iter().all(|&c| c > 500), "too few ordinary answers: {answered:?}");
        println!("fast bridge: 3000 random rounds equal for toInt, addVectors, multiplyEach, siluEach, normed, joined, attend, rope; floatsAt kept and equal; answers that were not failures {answered:?}");
    }
}
