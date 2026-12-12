    fn call(s: &Setup, layers: List<List<u64>>) -> R<List<i64>> { run(s.w.clone(), s.embed, s.norm, layers, nats(&s.tokens), nats(&s.dims), s.scale, s.spread, s.eps) }
    fn report(got: R<List<i64>>, s: &Setup, layers: usize, secs: f64) {
        match got {
            Ok(l) => {
                let n = length_list(l.clone());
                let first: Vec<String> = (0..8.min(n)).map(|i| format!("{:.6}", index_list(l.clone(), i).unwrap() as f64 / 65536.0)).collect();
                println!("forward, hidden state after {layers} layers ({n} wide, {secs:.0} s): generated {}", first.join(" "));
                println!("forward, hidden state after {layers} layers, float model:              {}", s.expect.get(1 + layers).map(String::as_str).unwrap_or("?"));
            }
            Err(_) => println!("forward, hidden state after {layers} layers: the generated code returned an error after {secs:.0} s"),
        }
    }
}
