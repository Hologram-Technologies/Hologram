// Appended by CI to the generated uor_text_asked and uor_text_answered crates (Text.File: the tokenizer over a GGUF
// file's own vocabulary), each with a line giving `answer(header, input, skip)`. QWEN_WEIGHTS is the GGUF file;
// TEXT_CASES has one case a line, "name;skip;input numbers;expected numbers", made from the original JavaScript's
// answers (kernels-trial/vectors/tokenizer.json). Every case must be equal.
#[cfg(test)]
mod text_file_test {
    use super::*;
    use std::io::Read;

    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }

    #[test]
    fn equal_to_the_original() {
        std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
            let mut head = Vec::new();
            std::fs::File::open(std::env::var("QWEN_WEIGHTS").unwrap()).unwrap().take(8 << 20).read_to_end(&mut head).unwrap();
            let w = Bytes(std::rc::Rc::from(&head[..]));
            let cases = std::fs::read_to_string(std::env::var("TEXT_CASES").unwrap()).unwrap();
            let (mut equal, mut all, mut slowest) = (0, 0, 0.0f64);
            let start = std::time::Instant::now();
            for case in cases.lines() {
                let part: Vec<&str> = case.split(';').collect();
                let input = numbers(part[2]).iter().rev().fold(List::nil(), |l, &x| List::cons(x, l));
                let t = std::time::Instant::now();
                let got = answer(w.clone(), input, part[1].parse().unwrap()).ok().unwrap();
                slowest = slowest.max(t.elapsed().as_secs_f64());
                let got: Vec<u64> = (0..length_list(got.clone())).map(|i| index_list(got.clone(), i).unwrap()).collect();
                all += 1;
                // The model gives a token's own bytes; the original's answer is text, where bytes that are no text became
                // U+FFFD. The caller makes the text (a character can span two tokens), so the same step is taken here.
                let got: Vec<u64> = if part[0].starts_with("decode") {
                    String::from_utf8_lossy(&got.iter().map(|&b| u8::try_from(b).unwrap()).collect::<Vec<u8>>()).bytes().map(u64::from).collect()
                } else { got };
                if got == numbers(part[3]) { equal += 1; } else { println!("text: DIFFERENT, {}: got {:?}", part[0], &got[..got.len().min(12)]); }
            }
            println!("text: {equal} of {all} cases equal to the original; {:.1} s in all, the slowest {slowest:.2} s", start.elapsed().as_secs_f64());
            assert!(all > 200 && equal == all, "text: a case differs");
        }).unwrap().join().unwrap();
    }
}
