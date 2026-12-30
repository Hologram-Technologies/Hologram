use std::env;
use std::fs;
use std::hint::black_box;
use std::time::Instant;

fn median(mut xs: Vec<f64>) -> (f64, f64, f64) {
    xs.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let n = xs.len();
    (xs[n / 2], xs[0], xs[n - 1])
}

fn time_ns(mut f: impl FnMut()) -> f64 {
    let t = Instant::now();
    f();
    t.elapsed().as_secs_f64()
}

fn main() {
    let mode = env::args().nth(1).expect("mode");
    let path = env::args().nth(2).expect("path");
    let bytes = fs::read(&path).expect("read");
    let runs: usize = env::args().nth(3).unwrap_or_else(|| "8".into()).parse().unwrap();
    let mut gen = Vec::new();
    let mut one = Vec::new();
    let mut many = Vec::new();
    for i in 0..runs {
        let order = if i % 2 == 0 { [0, 1, 2] } else { [2, 1, 0] };
        for which in order {
            if which == 0 {
                gen.push(time_ns(|| {
                    black_box(hologram_kernel_label::run(hologram_kernel_label::Bytes::lit(&bytes)).unwrap());
                }));
            } else if which == 1 {
                one.push(time_ns(|| {
                    let mut h = blake3::Hasher::new();
                    h.update(&bytes);
                    black_box(h.finalize());
                }));
            } else {
                many.push(time_ns(|| {
                    black_box(blake3::hash(&bytes));
                }));
            }
        }
    }
    let g = median(gen);
    let s = median(one);
    let d = median(many);
    println!("{mode} bytes={} runs={runs} generated_median={:.6} generated_min={:.6} generated_max={:.6} crate_single_median={:.6} crate_single_min={:.6} crate_single_max={:.6} crate_default_median={:.6} crate_default_min={:.6} crate_default_max={:.6}", bytes.len(), g.0, g.1, g.2, s.0, s.1, s.2, d.0, d.1, d.2);
}
