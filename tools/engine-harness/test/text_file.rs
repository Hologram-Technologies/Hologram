// Appended by CI to the generated uor_text_asked and uor_text_answered crates (Text.File: the tokenizer over a GGUF
// file's own vocabulary), each with a line giving `answer(header, input, skip)`. QWEN_WEIGHTS is the GGUF file;
// TEXT_CASES has one case a line, "name;skip;input numbers;expected numbers", made from the original JavaScript's
// answers (tools/engine-harness/vectors/tokenizer.json). Every case must be equal, number for number. One exception, for
// decoding: the model gives a token's own bytes, and the original's answer is text, where bytes that are no text have
// become U+FFFD. Where the original has a U+FFFD, the tokens' own bytes are read here from the file's vocabulary,
// without the model. If those are no text, the model must give exactly them, and they must become the original's text.
// The file alone decides which cases these are, and they must be exactly two (token 255, the lone byte 173).
#[cfg(test)]
mod text_file_test {
    use super::*;
    use std::io::Read;

    // The bytes of the given tokens, straight from the header: the strings under tokenizer.ggml.tokens, each of whose
    // letters stands for one byte (33-126, 161-172 and 174-255 for themselves, the others in order from 256).
    fn own_bytes(head: &[u8], ids: &[u64]) -> Vec<u64> {
        let le = |at: usize, n: usize| head[at..at + n].iter().rev().fold(0u64, |v, &b| v << 8 | u64::from(b));
        let key = b"tokenizer.ggml.tokens";
        let at = head.windows(key.len()).position(|w| w == key).unwrap() + key.len();
        assert_eq!((le(at, 4), le(at + 4, 4)), (9, 8), "text: the vocabulary is not a list of strings");
        let plain = |b: u32| matches!(b, 33..=126 | 161..=172 | 174..=255);
        let moved: Vec<u32> = (0..256).filter(|&b| !plain(b)).collect();
        ids.iter().flat_map(|&id| {
            assert!(id < le(at + 8, 8));
            let word = (0..id).fold(at + 16, |p, _| p + 8 + le(p, 8) as usize);
            let letters = std::str::from_utf8(&head[word + 8..word + 8 + le(word, 8) as usize]).unwrap();
            letters.chars().map(|c| u64::from(if plain(c as u32) { c as u32 } else { moved[c as usize - 256] })).collect::<Vec<_>>()
        }).collect()
    }

    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }

    #[test]
    fn equal_to_the_original() {
        std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
            let mut head = Vec::new();
            std::fs::File::open(std::env::var("QWEN_WEIGHTS").unwrap()).unwrap().take(8 << 20).read_to_end(&mut head).unwrap();
            let w = Bytes(std::rc::Rc::from(&head[..]));
            let cases = std::fs::read_to_string(std::env::var("TEXT_CASES").unwrap()).unwrap();
            let (mut equal, mut all, mut no_text) = (0, 0, 0);
            let mut times: Vec<(f64, &str, usize)> = Vec::new();
            let decoding = cases.starts_with("decode");
            let start = std::time::Instant::now();
            for case in cases.lines() {
                let part: Vec<&str> = case.split(';').collect();
                let input = numbers(part[2]).iter().rev().fold(List::nil(), |l, &x| List::cons(x, l));
                let t = std::time::Instant::now();
                let got = answer(w.clone(), input, part[1].parse().unwrap()).ok().unwrap();
                times.push((t.elapsed().as_secs_f64(), part[0], numbers(part[2]).len()));
                let got: Vec<u64> = (0..length_list(got.clone())).map(|i| index_list(got.clone(), i).unwrap()).collect();
                all += 1;
                let want = numbers(part[3]);
                let own = if decoding && want.windows(3).any(|b| b == [239, 191, 189]) { own_bytes(&head, &numbers(part[2])) } else { Vec::new() };
                let raw: Vec<u8> = own.iter().map(|&b| b as u8).collect();
                let same = if std::str::from_utf8(&raw).is_err() {
                    no_text += 1;
                    println!("text: {}: the file's own bytes {own:?} are no text; the model gives {got:?}", part[0]);
                    got == own && String::from_utf8_lossy(&raw).bytes().map(u64::from).eq(want)
                } else { got == want };
                if same { equal += 1; } else { println!("text: DIFFERENT, {}: got {:?}", part[0], &got[..got.len().min(12)]); }
            }
            let total = start.elapsed().as_secs_f64();
            // Each text's time, in order, thirty to a line: CI shows 300 letters of a line and the first 24 lines.
            if !decoding {
                for (i, line) in times.chunks(30).enumerate() {
                    println!("text: seconds from {}: {}", i * 30, line.iter().map(|t| format!("{:.2}", t.0)).collect::<Vec<_>>().join(" "));
                }
            }
            let slowest = times.iter().max_by(|a, b| a.0.total_cmp(&b.0)).unwrap();
            println!("text: {equal} of {all} cases equal to the original; {total:.1} s in all, the slowest {:.2} s, {} of {} numbers", slowest.0, slowest.1, slowest.2);
            println!("text: {no_text} of them are no text, compared with the file's own bytes");
            assert_eq!(no_text, if decoding { 2 } else { 0 }, "text: the number of cases that are no text has changed");
            assert!(all > 200 && equal == all, "text: a case differs");
        }).unwrap().join().unwrap();
    }
}
