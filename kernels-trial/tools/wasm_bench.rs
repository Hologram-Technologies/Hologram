
// ---- Appended by CI to a patched copy of uor_generate_q8 for the WebAssembly build. A program, not a test:
// ---- arguments are the GGUF file, its layout.txt and how many tokens to generate. It reports the time to the
// ---- first new token and the time per token after it, both from the same engine the native job measures.
pub fn bench_main() {
    use std::time::Instant;
    use std::io::Write;
    println!("wasm: started");
    let _ = std::io::stdout().flush();
    let args: Vec<String> = std::env::args().collect();
    let numbers = |l: &str| -> Vec<u64> { l.split_whitespace().map(|n| n.parse().unwrap()).collect() };
    let nats = |v: &[u64]| -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) };
    let layout: Vec<String> = std::fs::read_to_string(&args[2]).unwrap().lines().map(String::from).collect();
    let count: u64 = args[3].parse().unwrap();
    let t = Instant::now();
    let start = numbers(&layout[0])[0] as usize;
    // Read in 8 MB pieces: one 640 MB read is not what a page does, and some hosts handle it badly.
    let file = {
        use std::io::Read;
        let mut f = std::fs::File::open(&args[1]).unwrap();
        let mut out = Vec::with_capacity(f.metadata().map(|m| m.len() as usize).unwrap_or(0));
        let mut piece = vec![0u8; 8 << 20];
        loop { let n = f.read(&mut piece).unwrap(); if n == 0 { break; } out.extend_from_slice(&piece[..n]); }
        out
    };
    println!("wasm: {} bytes read", file.len());
    let _ = std::io::stdout().flush();
    let w = Bytes(std::rc::Rc::from(&file[start..]));
    drop(file);
    println!("wasm: weights read into memory in {:.2} s", t.elapsed().as_secs_f64());
    let c: Vec<i64> = layout[3].split_whitespace().map(|n| n.parse().unwrap()).collect();
    let (embed, norm, dims, tokens) = (numbers(&layout[1])[0], numbers(&layout[1])[1], numbers(&layout[2]), numbers(&layout[4]));
    let layers = layout[5..].iter().rev().fold(List::nil(), |l, x| List::cons(nats(&numbers(x)), l));
    let go = |n: u64| -> (Vec<u64>, f64) {
        let t = Instant::now();
        let got = run(w.clone(), embed, norm, layers.clone(), nats(&dims), c[0], c[1], c[2], nats(&tokens), n);
        let secs = t.elapsed().as_secs_f64();
        (got.map(|l| l.items().to_vec()).unwrap_or_default(), secs)
    };
    let (first, ttft) = go(1);
    println!("wasm: first token {:?} after {} prompt tokens in {ttft:.2} s", first, tokens.len());
    let (all, secs) = go(count);
    let each = (secs - ttft) / (count.max(2) - 1) as f64;
    println!("wasm: {} tokens in {secs:.2} s; after the first, {:.3} s a token ({:.2} tokens a second)", all.len(), each, 1.0 / each.max(1e-9));
    println!("wasm: tokens {}", all.iter().map(|t| t.to_string()).collect::<Vec<_>>().join(" "));
    q8::summary();
    fast::summary();
}
