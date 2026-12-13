    // Model.Resume::savedAfter / Quant.Resume::savedAfter: the prompt but its last token is fed, and the cache is
    // written as bytes (State.Saved): a 32-byte name, layer count, key-value heads, head width, position count,
    // then each cache entry's numbers as little-endian i32, oldest position first. QWEN_SAVE is where it goes.
    // The name here is a fixed 32-byte test name, not yet the model file's chain name.
    pub const NAME: [u64; 32] = [7, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31];
    fn call(s: &Setup, layers: List<List<u64>>) -> R<List<u64>> {
        run(s.w.clone(), s.embed, s.norm, layers, nats(&s.dims), s.scale, s.spread, s.eps, nats(&NAME), nats(&s.tokens[..s.tokens.len() - 1]))
    }
    fn report(got: R<List<u64>>, s: &Setup, layers: usize, secs: f64) {
        match got {
            Ok(l) => {
                let bytes: Vec<u8> = l.items().iter().map(|b| *b as u8).collect();
                let word = |i: usize| u32::from_le_bytes([bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]]);
                if bytes.len() < 48 { println!("save: the state was not written ({} bytes; a number did not fit in 32 bits, or the name was wrong)", bytes.len()); return; }
                std::fs::write(std::env::var("QWEN_SAVE").unwrap(), &bytes).unwrap();
                println!("save: {} prompt tokens fed through {layers} layers and written as {} bytes in {secs:.1} s; header says {} layers, {} key-value heads, width {}, {} positions",
                    s.tokens.len() - 1, bytes.len(), word(32), word(36), word(40), word(44));
            }
            Err(_) => println!("save: the generated code returned an error after {secs:.1} s"),
        }
    }
}
