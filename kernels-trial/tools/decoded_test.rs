// The LexLean decoder (Text.Bpe.decoded): Hugging Face's ids for each text give back the text's exact bytes.
#[cfg(test)]
mod decoded_test {
    use super::*;
    use super::tokenizer_data::*;
    #[test]
    fn decoded_gives_the_text_back() {
        on_a_large_stack(|| {
            if dir().is_none() { println!("decoded: skipped, TOKENIZER_DATA is not set"); return; }
            let (v, _) = vocab();
            let (mut equal, mut all) = (0, 0);
            for c in cases() {
                let Case::Text(text, ids) = c else { continue };
                let got = match run(v.clone(), nats(&ids)) { Ok(l) => vec(l), Err(_) => panic!("decoded: run returned an error") };
                all += 1; if got == text { equal += 1; } else { println!("decoded: DIFFERENT for {:?}", String::from_utf8_lossy(&text)); }
            }
            println!("decoded: {equal} of {all} texts given back byte for byte");
            assert_eq!(equal, all);
        });
    }
}
