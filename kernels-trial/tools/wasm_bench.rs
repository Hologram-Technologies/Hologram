// ---- Appended by CI to a patched copy of uor_generate_q8 for the WebAssembly build, with uor_gguf_plan (Load.File.plan)
// ---- beside it as a dependency. A program, not a test: arguments are the GGUF file, how many tokens to generate, then
// ---- the prompt's token ids. The LexLean reader opens the file's header and gives the layout (no layout file); the
// ---- generator runs on it. It reports the time to the first new token and the time per token after it.
pub fn bench_main() {
    use std::time::Instant;
    use std::io::Write;
    println!("wasm: started");
    let _ = std::io::stdout().flush();
    let args: Vec<String> = std::env::args().collect();
    let count: u64 = args[2].parse().unwrap();
    let tokens: Vec<u64> = args[3..].iter().map(|n| n.parse().unwrap()).collect();
    let nats = |v: &[u64]| -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) };
    let t = Instant::now();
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
    // The header is small next to the file: the reader sees the first 32 MB, enough for any vocabulary we serve.
    let head = uor_gguf_plan::Bytes(std::rc::Rc::from(&file[..file.len().min(32 << 20)]));
    let plan = uor_gguf_plan::run(head, file.len() as u64).unwrap();
    let p: Vec<u64> = (0..uor_gguf_plan::length_list(plan.clone())).map(|i| uor_gguf_plan::index_list(plan.clone(), i).unwrap()).collect();
    // A refused file gives the reader's code (1 to 11, Load.File.verdict) and then its reason's letters; a served one
    // starts with where its data starts, past the 24-byte header. Stop before generating anything.
    assert!(p[0] > 23, "\nwasm: refused: {} (code {})", String::from_utf8_lossy(&p[1..].iter().map(|&b| b as u8).collect::<Vec<u8>>()), p[0]);
    assert_eq!((p.len() - 12) % 11, 0, "wasm: the reader's plan is misshapen");
    println!("wasm: the reader opened the header: data at {}, {} layers", p[0], (p.len() - 12) / 11);
    let w = Bytes(std::rc::Rc::from(&file[p[0] as usize..]));
    drop(file);
    println!("wasm: weights read into memory in {:.2} s", t.elapsed().as_secs_f64());
    let layers = p[12..].chunks(11).rev().fold(List::nil(), |l, x| List::cons(nats(x), l));
    let prompt = nats(&tokens);
    let go = |n: u64| -> (Vec<u64>, f64) {
        let t = Instant::now();
        let got = run(w.clone(), p[1], p[2], layers.clone(), nats(&p[3..9]), p[9] as i64, p[10] as i64, p[11] as i64, prompt.clone(), n);
        (got.map(|l| l.items().to_vec()).unwrap_or_default(), t.elapsed().as_secs_f64())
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
