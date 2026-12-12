    // The typed choice (Model.Choice): a prompt and a list of allowed answer tokens in, the index of the answer and
    // each answer's share (scaled by 2^16) out. QWEN_CHOICE holds the cases, three lines each: the prompt's token
    // ids, the allowed token ids, and the float model's shares for them.
    type Case = (Vec<u64>, Vec<u64>, Vec<f64>, R<List<i64>>, f64);
    fn call(s: &Setup, layers: List<List<u64>>) -> Vec<Case> {
        let text = std::fs::read_to_string(std::env::var("QWEN_CHOICE").unwrap()).unwrap();
        let lines: Vec<&str> = text.lines().collect();
        lines.chunks(3).filter(|c| c.len() == 3).map(|c| {
            let (prompt, allowed) = (numbers(c[0]), numbers(c[1]));
            let want: Vec<f64> = c[2].split_whitespace().map(|n| n.parse().unwrap()).collect();
            let t = Instant::now();
            let got = run(s.w.clone(), s.embed, s.norm, layers.clone(), nats(&s.dims), s.scale, s.spread, s.eps, nats(&prompt), nats(&allowed));
            (prompt, allowed, want, got, t.elapsed().as_secs_f64())
        }).collect()
    }
    fn report(cases: Vec<Case>, _s: &Setup, layers: usize, _secs: f64) {
        for (prompt, allowed, want, got, secs) in cases {
            match got {
                Ok(l) => {
                    let v: Vec<i64> = (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect();
                    let shares: Vec<String> = v[1..].iter().map(|x| format!("{:.4}", *x as f64 / 65536.0)).collect();
                    let best = want.iter().enumerate().fold(0, |b, (i, x)| if *x > want[b] { i } else { b });
                    let worst = v[1..].iter().zip(&want).map(|(g, w)| (*g as f64 / 65536.0 - w).abs()).fold(0f64, f64::max);
                    println!("forward, choice among {:?} after {} prompt tokens ({layers} layers, {secs:.0} s):", allowed, prompt.len());
                    println!("forward, choice:   generated answers index {} with shares {}", v[0], shares.join(" "));
                    println!("forward, choice:   float model answers index {best} with shares {}; largest difference {worst:.4}", want.iter().map(|x| format!("{x:.4}")).collect::<Vec<_>>().join(" "));
                }
                Err(_) => println!("forward, choice: the generated code returned an error after {secs:.0} s"),
            }
        }
    }
}
