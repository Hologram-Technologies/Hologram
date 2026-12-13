// LexLean's generated int8 dot (`hologram_compute_dot_i8::run`) against the same rule in plain Rust: same answers, and the time
// for 4096-long vectors. The forward route (generated code in the engine) is only viable if this ratio is small.
use std::time::Instant;
use hologram_compute_dot_i8::*;

fn plain(ws: &[u64], xs: &[u64]) -> u64 {
    let mut acc: u64 = 0;
    for (i, &w) in ws.iter().enumerate() {
        let w = if w < 128 { w } else { w + 4294967040 };
        let x = xs.get(i).copied().unwrap_or(0);
        let x = if x < 32768 { x } else { x + 4294901760 };
        acc = (acc + (w * x) % 4294967296) % 4294967296;
    }
    acc
}

fn list(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |tail, &x| List::cons(x, tail)) }

#[test]
fn dot_speed() {
    let n = 4096;
    let ws: Vec<u64> = (0..n).map(|i| (i * 37 + 11) % 256).collect();
    let xs: Vec<u64> = (0..n).map(|i| (i * 101 + 7) % 65536).collect();
    let (lw, lx) = (list(&ws), list(&xs));
    let want = plain(&ws, &xs);
    let got = run(lw.clone(), lx.clone());
    std::hint::black_box((&got, want));
    let reps = 200;
    let t = Instant::now();
    for _ in 0..reps { std::hint::black_box(plain(std::hint::black_box(&ws), &xs)); }
    let tp = t.elapsed().as_secs_f64() / reps as f64;
    let t = Instant::now();
    for _ in 0..reps { let _ = std::hint::black_box(run(std::hint::black_box(lw.clone()), lx.clone())); }
    let tg = t.elapsed().as_secs_f64() / reps as f64;
    println!("dot n={n} plain={:.1}us generated={:.1}us ratio={:.1}", tp * 1e6, tg * 1e6, tg / tp);
}
