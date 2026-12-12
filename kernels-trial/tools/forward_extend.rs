    // Quant.Resume::extended: tokens appended to a saved state (empty bytes: from nothing) give the new state. Fed in
    // two pieces, the prompt but its last token must give the same bytes as Quant.Resume::savedAfter wrote for it
    // in one (QWEN_SAVE); a state offered under another name must give nothing.
    const NAME: [u64; 32] = [7, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31];
    fn bytes_of(l: &List<u64>) -> Vec<u8> { l.items().iter().map(|b| *b as u8).collect() }
    fn call(s: &Setup, layers: List<List<u64>>) -> (R<List<u64>>, R<List<u64>>, R<List<u64>>, f64, f64, usize, f64, f64) {
        let fed = &s.tokens[..s.tokens.len() - 1];
        let (a, b) = fed.split_at(fed.len() / 2);
        let go = |name: &[u64], saved: &[u8], tokens: &[u64]| run(s.w.clone(), s.embed, s.norm, layers.clone(), nats(&s.dims), s.scale, s.spread, s.eps, nats(name), Bytes(std::rc::Rc::from(saved)), nats(tokens));
        let t = Instant::now();
        let first = go(&NAME, &[], a);
        let t1 = t.elapsed().as_secs_f64();
        let first_bytes = first.as_ref().map(bytes_of).unwrap_or_default();
        let t = Instant::now();
        let second = go(&NAME, &first_bytes, b);
        let t2 = t.elapsed().as_secs_f64();
        let mut other = NAME; other[0] = 8;
        let wrong = go(&other, &first_bytes, b);
        // Prompt reading at length: the prompt and the reference reply (69 tokens) from nothing, then the same
        // tokens as 40 already read and the rest appended.
        let long: Vec<u64> = s.tokens.iter().copied().chain(s.expect.last().map(|l| l.split_whitespace().map(|n| n.parse::<u64>().unwrap()).collect::<Vec<_>>()).unwrap_or_default()).collect();
        let t = Instant::now();
        let all = go(&NAME, &[], &long).map(|l| bytes_of(&l)).unwrap_or_default();
        let t3 = t.elapsed().as_secs_f64();
        let part = go(&NAME, &[], &long[..40]).map(|l| bytes_of(&l)).unwrap_or_default();
        let t = Instant::now();
        let rest = go(&NAME, &part, &long[40..]).map(|l| bytes_of(&l)).unwrap_or_default();
        let t4 = t.elapsed().as_secs_f64();
        println!("extend: {} tokens read from nothing in {t3:.2} s ({:.1} tokens a second); the last {} appended to 40 in {t4:.2} s; {}",
            long.len(), long.len() as f64 / t3.max(1e-9), long.len() - 40, if !all.is_empty() && all == rest { "the same bytes either way" } else { "DIFFERENT bytes" });
        (first, second, wrong, t1, t2, long.len(), t3, t4)
    }
    fn report(got: (R<List<u64>>, R<List<u64>>, R<List<u64>>, f64, f64, usize, f64, f64), s: &Setup, layers: usize, _secs: f64) {
        let fed = s.tokens.len() - 1;
        let (a, b) = (fed / 2, fed - fed / 2);
        match &got.2 { Ok(l) => println!("extend: under another name the state gives {} bytes (nothing is right)", length_list(l.clone())), Err(_) => println!("extend: under another name the generated code returned an error") }
        let (Ok(first), Ok(second)) = (&got.0, &got.1) else { println!("extend: the generated code returned an error"); return };
        let whole = std::fs::read(std::env::var("QWEN_SAVE").unwrap()).unwrap();
        let mine = bytes_of(second);
        println!("extend: {a} tokens from nothing ({} bytes) in {:.1} s, then {b} more ({} bytes) in {:.1} s, through {layers} layers", length_list(first.clone()), got.3, mine.len(), got.4);
        println!("extend: {}", if mine == whole { format!("the same {} bytes as saving all {fed} at once", whole.len()) } else { format!("DIFFERENT from saving all {fed} at once ({} bytes against {})", mine.len(), whole.len()) });
    }
}
