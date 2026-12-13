    // The cached model (Model.Cached): the prompt is fed once, then each new token costs one position.
    fn count() -> u64 { std::env::var("QWEN_COUNT").ok().and_then(|n| n.parse().ok()).unwrap_or(6) }
    fn call(s: &Setup, layers: List<List<u64>>) -> R<List<u64>> { run(s.w.clone(), s.embed, s.norm, layers, nats(&s.dims), s.scale, s.spread, s.eps, nats(&s.tokens), count()) }
    fn report(got: R<List<u64>>, s: &Setup, layers: usize, secs: f64) {
        match got {
            Ok(l) => {
                let n = length_list(l.clone());
                let ids: Vec<String> = (0..n).map(|i| index_list(l.clone(), i).unwrap().to_string()).collect();
                let want: Vec<&str> = s.expect.last().map(|t| t.split_whitespace().take(n as usize).collect()).unwrap_or_default();
                let same = ids.iter().zip(&want).take_while(|(a, b)| a.as_str() == **b).count();
                println!("forward, generate: LexLean's generated code answers {}", ids.join(" "));
                println!("forward, generate: the float model answers        {}", want.join(" "));
                println!("forward, generate: {same} of {n} leading tokens equal; {} prompt tokens then {n} new ones through {layers} layers in {secs:.0} s", s.tokens.len());
            }
            Err(_) => println!("forward, generate: the generated code returned an error after {secs:.0} s ({layers} layers)"),
        }
    }
}
