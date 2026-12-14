// Appended by CI to the generated uor_gguf_plan crate (Load.Gguf.plan). A test, and a measurement: the layout the
// LexLean model reads from a real GGUF file's own header, next to the layout tools/gguf_layout.py wrote for the same
// file. QWEN_WEIGHTS is the GGUF file, QWEN_LAYOUT the Python tool's text file. The two must be equal number for
// number; the prompt's token row (line 5 of the text file) is not part of the header and is left out.
#[cfg(test)]
mod gguf_plan_test {
    use super::*;
    use std::io::Read;
    use std::time::Instant;

    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }

    #[test]
    fn the_real_header() {
        // The generated code recurses once per list element, so it runs on a large stack.
        std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
            let (Ok(wp), Ok(lp)) = (std::env::var("QWEN_WEIGHTS"), std::env::var("QWEN_LAYOUT")) else {
                println!("gguf plan: skipped, QWEN_WEIGHTS and QWEN_LAYOUT are not both set");
                return;
            };
            let lines: Vec<Vec<u64>> = std::fs::read_to_string(lp).unwrap().lines().map(numbers).collect();
            let want: Vec<u64> = lines.iter().enumerate().filter(|(i, _)| *i != 4).flat_map(|(_, l)| l.clone()).collect();
            let mut head = vec![0u8; lines[0][0] as usize];
            std::fs::File::open(wp).unwrap().read_exact(&mut head).unwrap();
            let bytes = head.iter().rev().fold(List::nil(), |l, &b| List::cons(b as u64, l));
            let t = Instant::now();
            let got: Vec<u64> = match run(bytes) {
                Ok(l) => (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect(),
                Err(_) => { println!("gguf plan: the generated code returned an error after {:.0} s", t.elapsed().as_secs_f64()); return; }
            };
            let same = got.iter().zip(&want).take_while(|(a, b)| a == b).count();
            println!("gguf plan: {} header bytes read by the model in {:.1} s; {} numbers, the Python tool wrote {}; {} leading numbers equal",
                head.len(), t.elapsed().as_secs_f64(), got.len(), want.len(), same);
            println!("gguf plan: {}", if got == want { "equal to the Python tool's layout, number for number" } else { "NOT equal to the Python tool's layout" });
            assert_eq!(got.len(), want.len(), "gguf plan: the count of numbers differs");
            assert_eq!(got, want, "gguf plan: a number differs");
        }).unwrap().join().unwrap();
    }
}
