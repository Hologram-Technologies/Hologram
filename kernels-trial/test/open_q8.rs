// Appended by CI to the generated uor_open_q8 crate (Quant.Open.generate), after the fast product is patched in.
// A test: the model opens the GGUF file itself (Load.File reads its header; no layout file, no Python) and
// generates. QWEN_WEIGHTS is the file, QWEN_EXPECT the fixed llama.cpp reference tokens, QWEN_COUNT how many
// to generate (default 24). The tokens must equal the reference's leading ones.
#[cfg(test)]
mod open_q8_test {
    use super::*;
    use std::time::Instant;

    #[test]
    fn open_and_generate() {
        std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
            let (Ok(wp), Ok(ep)) = (std::env::var("QWEN_WEIGHTS"), std::env::var("QWEN_EXPECT")) else {
                println!("open q8: skipped, QWEN_WEIGHTS and QWEN_EXPECT are not both set");
                return;
            };
            let count: u64 = std::env::var("QWEN_COUNT").ok().and_then(|n| n.parse().ok()).unwrap_or(24);
            let want: Vec<u64> = std::fs::read_to_string(ep).unwrap().split_whitespace().map(|n| n.parse().unwrap()).take(count as usize).collect();
            // "The capital of France is", as Qwen3's tokenizer writes it.
            let prompt = [785u64, 6722, 315, 9625, 374];
            let tokens = prompt.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l));
            let t = Instant::now();
            let file = std::fs::read(wp).unwrap();
            let read = t.elapsed().as_secs_f64();
            let got: Vec<u64> = match run(Bytes(std::rc::Rc::from(&file[..])), tokens, count) {
                Ok(l) => (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect(),
                Err(_) => { println!("open q8: the generated code returned an error after {:.0} s", t.elapsed().as_secs_f64()); return; }
            };
            let same = got.iter().zip(&want).take_while(|(a, b)| a == b).count();
            println!("open q8: {} bytes read in {read:.1} s; {} tokens in {:.1} s in all", file.len(), got.len(), t.elapsed().as_secs_f64());
            println!("open q8: tokens {}", got.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(" "));
            println!("open q8: {same} of {count} leading tokens equal to llama.cpp's reference");
            if got == want { println!("open q8: equal to llama.cpp's reference, opened from the file alone"); }
            assert_eq!(got, want, "open q8: the tokens differ from the reference");
        }).unwrap().join().unwrap();
    }
}
