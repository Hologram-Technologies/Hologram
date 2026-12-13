    // Model.Resume::continued / Quant.Resume::continued: read the saved state (QWEN_SAVE), feed the prompt's last
    // token at the saved position, and generate. It must give the same tokens as generating from the whole prompt;
    // a state offered under another name must give nothing.
    const NAME: [u64; 32] = [7, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31];
    fn count() -> u64 { std::env::var("QWEN_COUNT").ok().and_then(|n| n.parse().ok()).unwrap_or(6) }
    fn call(s: &Setup, layers: List<List<u64>>) -> (R<List<u64>>, R<List<u64>>) {
        let file = std::fs::read(std::env::var("QWEN_SAVE").unwrap()).unwrap();
        let saved = Bytes(std::rc::Rc::from(&file[..]));
        let last = nats(&s.tokens[s.tokens.len() - 1..]);
        let mut other = NAME; other[0] = 8;
        let wrong = run(s.w.clone(), s.embed, s.norm, layers.clone(), nats(&s.dims), s.scale, s.spread, s.eps, nats(&other), saved.clone(), last.clone(), count());
        (run(s.w.clone(), s.embed, s.norm, layers, nats(&s.dims), s.scale, s.spread, s.eps, nats(&NAME), saved, last, count()), wrong)
    }
    fn report(got: (R<List<u64>>, R<List<u64>>), s: &Setup, layers: usize, secs: f64) {
        match got.1 {
            Ok(l) => println!("resume: under another name the state gives {} tokens (nothing is right)", length_list(l)),
            Err(_) => println!("resume: under another name the generated code returned an error"),
        }
        match got.0 {
            Ok(l) => {
                let n = length_list(l.clone());
                let ids: Vec<String> = (0..n).map(|i| index_list(l.clone(), i).unwrap().to_string()).collect();
                let want: Vec<&str> = s.expect.last().map(|t| t.split_whitespace().take(n as usize).collect()).unwrap_or_default();
                let same = ids.iter().zip(&want).take_while(|(a, b)| a.as_str() == **b).count();
                println!("resume: from the saved state             {}", ids.join(" "));
                println!("resume: the reference answers            {}", want.join(" "));
                println!("resume: {same} of {n} leading tokens equal; one token fed at the saved position, then {n} new ones through {layers} layers in {secs:.1} s");
            }
            Err(_) => println!("resume: the generated code returned an error after {secs:.1} s"),
        }
    }
}
