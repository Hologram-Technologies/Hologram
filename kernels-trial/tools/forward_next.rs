    fn call(s: &Setup, layers: List<List<u64>>) -> R<u64> { run(s.w.clone(), s.embed, s.norm, layers, nats(&s.tokens), nats(&s.dims), s.scale, s.spread, s.eps) }
    fn report(got: R<u64>, s: &Setup, layers: usize, secs: f64) {
        match got {
            Ok(id) => println!("forward, next token: LexLean's generated code answers {id}, the float model {}; {} tokens through {layers} layers in {secs:.0} s", s.expect[0], s.tokens.len()),
            Err(_) => println!("forward, next token: the generated code returned an error after {secs:.0} s ({layers} layers)"),
        }
    }
}
