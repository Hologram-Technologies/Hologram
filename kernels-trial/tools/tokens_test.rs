// The LexLean tokenizer (Text.Bpe.tokens) against Hugging Face's tokenizers library on the same tokenizer.json.
#[cfg(test)]
mod tokens_test {
    use super::*;
    use super::tokenizer_data::*;
    #[test]
    fn tokens_equal_hugging_face() {
        on_a_large_stack(|| {
            if dir().is_none() { println!("tokens: skipped, TOKENIZER_DATA is not set"); return; }
            let (v, _) = vocab(); let r = ranges(); let (count, _) = counts();
            let (mut equal, mut all) = (0, 0);
            for c in cases() {
                let Case::Text(text, want) = c else { continue };
                let t = std::time::Instant::now();
                let got = match run(v.clone(), count, r.clone(), nats(&text)) { Ok(l) => vec(l), Err(_) => panic!("tokens: run returned an error") };
                all += 1; if got == want { equal += 1; }
                println!("tokens: {} for {:?} in {:.2} s{}", if got == want { "equal" } else { "DIFFERENT" }, String::from_utf8_lossy(&text),
                    t.elapsed().as_secs_f64(), if got == want { String::new() } else { format!("\n  got  {got:?}\n  want {want:?}") });
            }
            println!("tokens: {equal} of {all} texts equal to Hugging Face's tokenizers");
            assert_eq!(equal, all);
        });
    }
}
