
// Appended by CI to the generated uor_next_token and uor_last_hidden crates. The LexLean-native forward pass on a
// real model's weight bytes, as a measurement: it prints what the generated code answers next to what the float
// model answers (tools/qwen_layout.py) and never fails, since this is the first time the model meets real weights.
// QWEN_WEIGHTS is the safetensors file, QWEN_LAYOUT and QWEN_EXPECT the two text files, QWEN_LAYERS how many layers.
#[cfg(test)]
mod forward_test {
    use super::*;
    use std::time::Instant;

    fn nats(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }

    struct Setup { w: Bytes, embed: u64, norm: u64, layers: Vec<Vec<u64>>, tokens: Vec<u64>, dims: Vec<u64>, scale: i64, spread: i64, eps: i64, expect: Vec<String> }

    fn setup() -> Option<Setup> {
        let (Ok(wp), Ok(lp), Ok(ep)) = (std::env::var("QWEN_WEIGHTS"), std::env::var("QWEN_LAYOUT"), std::env::var("QWEN_EXPECT")) else {
            println!("forward: skipped, QWEN_WEIGHTS, QWEN_LAYOUT and QWEN_EXPECT are not all set");
            return None;
        };
        let layout: Vec<String> = std::fs::read_to_string(lp).unwrap().lines().map(String::from).collect();
        let start = numbers(&layout[0])[0] as usize;
        let file = std::fs::read(wp).unwrap();
        let w = Bytes(std::rc::Rc::from(&file[start..]));
        drop(file);
        let c: Vec<i64> = layout[3].split_whitespace().map(|n| n.parse().unwrap()).collect();
        Some(Setup { w, embed: numbers(&layout[1])[0], norm: numbers(&layout[1])[1], dims: numbers(&layout[2]), scale: c[0], spread: c[1], eps: c[2],
            tokens: numbers(&layout[4]), layers: layout[5..].iter().map(|l| numbers(l)).collect(),
            expect: std::fs::read_to_string(ep).unwrap().lines().map(String::from).collect() })
    }

    // The generated code recurses once per list element (151,936 scores at the end), so it runs on a large stack.
    fn on_a_large_stack(f: impl FnOnce() + Send + 'static) {
        std::thread::Builder::new().stack_size(8 << 30).spawn(f).unwrap().join().unwrap();
    }

    #[test]
    fn real_weights() {
        on_a_large_stack(|| {
            let Some(s) = setup() else { return };
            let take: usize = std::env::var("QWEN_LAYERS").ok().and_then(|n| n.parse().ok()).unwrap_or(s.layers.len());
            let layers = s.layers[..take.min(s.layers.len())].iter().rev().fold(List::nil(), |l, x| List::cons(nats(x), l));
            let t = Instant::now();
            let got = run(s.w.clone(), s.embed, s.norm, layers, nats(&s.tokens), nats(&s.dims), s.scale, s.spread, s.eps);
            let secs = t.elapsed().as_secs_f64();
            report(got, &s, take, secs);
        });
    }
