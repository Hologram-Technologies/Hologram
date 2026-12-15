// Appended by CI to the generated uor_gguf_plan crate (Load.File.plan, the reader over the file's own bytes). The
// layout the LexLean model reads from a real GGUF file's own header, written as the text file the 8-bit steps read
// (QWEN_LAYOUT_OUT: line 1 where the tensor data starts, line 2 the embedding and last norm, line 3 the shape, line 4
// the attention scale, rotation spread and epsilon, line 5 the prompt's token ids from QWEN_PROMPT, then one line of
// eleven offsets per layer). QWEN_WEIGHTS is the GGUF file. A file already at QWEN_LAYOUT is compared number for number.
#[cfg(test)]
mod gguf_plan_test {
    use super::*;
    use std::io::Read;
    use std::time::Instant;

    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }
    fn line(v: &[u64]) -> String { v.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(" ") }

    #[test]
    fn the_real_header() {
        // The header is small next to the file: read the first 32 MB, enough for any vocabulary we serve.
        std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
            let Ok(wp) = std::env::var("QWEN_WEIGHTS") else { println!("gguf plan: skipped, QWEN_WEIGHTS is not set"); return; };
            let mut head = Vec::new();
            std::fs::File::open(wp).unwrap().take(32 << 20).read_to_end(&mut head).unwrap();
            let t = Instant::now();
            let got: Vec<u64> = match run(Bytes(std::rc::Rc::from(&head[..]))) {
                Ok(l) => (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect(),
                Err(_) => panic!("gguf plan: the generated code returned an error after {:.0} s", t.elapsed().as_secs_f64()),
            };
            assert!(got.len() > 12 && (got.len() - 12) % 11 == 0, "gguf plan: the file was refused or misread ({} numbers)", got.len());
            println!("gguf plan: {} numbers read by the model from the header in {:.1} s; data starts at {}", got.len(), t.elapsed().as_secs_f64(), got[0]);
            let prompt = std::env::var("QWEN_PROMPT").unwrap_or_default().replace(',', " ");
            let mut text = vec![line(&got[..1]), line(&got[1..3]), line(&got[3..9]), line(&got[9..12]), prompt];
            text.extend(got[12..].chunks(11).map(line));
            if let Ok(out) = std::env::var("QWEN_LAYOUT_OUT") { std::fs::write(out, text.join("\n") + "\n").unwrap(); }
            if let Some(old) = std::env::var("QWEN_LAYOUT").ok().and_then(|p| std::fs::read_to_string(p).ok()) {
                let want: Vec<u64> = old.lines().enumerate().filter(|(i, _)| *i != 4).flat_map(|(_, l)| numbers(l)).collect();
                assert_eq!(got, want, "gguf plan: the model's layout differs from the file at QWEN_LAYOUT");
                println!("gguf plan: equal to the layout at QWEN_LAYOUT, number for number");
            }
        }).unwrap().join().unwrap();
    }
}
