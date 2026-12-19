// The LexLean chat template and tokenizer (Text.Chat.chat) against Hugging Face's tokenizers on Qwen3's template text
// (thinking off, ending at the assistant's opening).
#[cfg(test)]
mod chat_test {
    use super::*;
    use super::tokenizer_data::*;
    #[test]
    fn chat_tokens_equal_hugging_face() {
        on_a_large_stack(|| {
            if dir().is_none() { println!("chat: skipped, TOKENIZER_DATA is not set"); return; }
            let (v, _) = vocab(); let r = ranges(); let (count, specials) = counts();
            let (mut equal, mut all) = (0, 0);
            for c in cases() {
                let Case::Chat(roles, msgs, want) = c else { continue };
                let contents = msgs.iter().rev().fold(List::nil(), |l, m| List::cons(nats(m), l));
                let t = std::time::Instant::now();
                let got = match run(v.clone(), count, r.clone(), nats(&specials), nats(&roles), contents) { Ok(l) => vec(l), Err(_) => panic!("chat: run returned an error") };
                all += 1; if got == want { equal += 1; }
                println!("chat: {} for {} messages, {} tokens in {:.2} s{}", if got == want { "equal" } else { "DIFFERENT" }, roles.len(), got.len(),
                    t.elapsed().as_secs_f64(), if got == want { String::new() } else { format!("\n  got  {got:?}\n  want {want:?}") });
            }
            println!("chat: {equal} of {all} conversations equal to Hugging Face's tokenizers");
            assert_eq!(equal, all);
        });
    }
}
