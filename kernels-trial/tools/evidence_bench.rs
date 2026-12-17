// ---- Appended by CI to a patched copy of uor_evidence_q8 (Quant.Evidence.evidence), with the file's reader
// ---- (uor_gguf_plan) and the generator (uor_generate_q8) beside it as dependencies. A program that says which bytes the
// ---- engine makes, for the check that they are the same on every machine (tools/same-bytes). Arguments: the GGUF file,
// ---- a count of tokens to generate with one letter before it, then the prompt's token ids. The letter:
// ----   a  tokens, memory and scores
// ----   p  the same, and the memory once more as the job "planted": the plain side of the planted case
// ----   x  only "planted", with one byte of the weights changed after the input was addressed: the changed side
// ---- With the letter h and no prompt it gives the file's own address, so that a program is addressed by the same code.
// ---- One line each: evidence <job> <length> <address>, and one line "evidence input <address>". No floating point.
pub fn evidence_main() {
    use std::io::{Read, Write};
    println!("wasm: started");
    let _ = std::io::stdout().flush();
    let args: Vec<String> = std::env::args().collect();
    let (mode, count) = args[2].split_at(1);
    assert!(["a", "p", "x", "h"].contains(&mode), "wasm: unknown mode {mode}");
    let mut file = {
        let mut f = std::fs::File::open(&args[1]).unwrap();
        let mut out = Vec::with_capacity(f.metadata().map(|m| m.len() as usize).unwrap_or(0));
        let mut piece = vec![0u8; 8 << 20];
        loop { let n = f.read(&mut piece).unwrap(); if n == 0 { break; } out.extend_from_slice(&piece[..n]); }
        out
    };
    assert!(!file.is_empty(), "wasm: the file is empty");
    let whole = blake3::hash(&file);
    if mode == "h" { println!("evidence file {} blake3:{}", file.len(), whole.to_hex()); return; }
    let count: u64 = count.parse().unwrap();
    let tokens: Vec<u64> = args[3..].iter().map(|n| n.parse().unwrap()).collect();
    assert!(count > 0 && !tokens.is_empty(), "wasm: nothing was asked");
    let four = |v: &[u64]| -> Vec<u8> { v.iter().flat_map(|t| u32::try_from(*t).unwrap().to_le_bytes()).collect() };
    // The input: the file's address, how many tokens are asked for, the prompt's tokens.
    let mut asked = whole.as_bytes().to_vec();
    asked.extend(four(&[count]));
    asked.extend(four(&tokens));
    println!("evidence input blake3:{}", blake3::hash(&asked).to_hex());
    let head = uor_gguf_plan::Bytes(std::rc::Rc::from(&file[..file.len().min(32 << 20)]));
    let plan = uor_gguf_plan::run(head, file.len() as u64).unwrap();
    let p: Vec<u64> = (0..uor_gguf_plan::length_list(plan.clone())).map(|i| uor_gguf_plan::index_list(plan.clone(), i).unwrap()).collect();
    assert!(p[0] > 23, "wasm: refused (code {})", p[0]);
    assert_eq!((p.len() - 12) % 11, 0, "wasm: the reader's plan is misshapen");
    let (embed, dims) = (p[1], &p[3..9]);
    if mode == "x" {
        // The first weight of the prompt's first token: its row starts at embed, 34 bytes for 32 weights, two of them the scale.
        let at = p[0] + embed + tokens[0] * (dims[0] / 32 * 34) + 2;
        file[at as usize] ^= 1;
        println!("wasm: one bit of byte {at} changed");
    }
    let weights: std::rc::Rc<[u8]> = std::rc::Rc::from(&file[p[0] as usize..]);
    drop(file);
    let say = |job: &str, bytes: &[u8]| println!("evidence {job} {} blake3:{}", bytes.len(), blake3::hash(bytes).to_hex());
    if mode != "x" {
        use uor_generate_q8::{Bytes as GBytes, List as GList};
        let nats = |v: &[u64]| -> GList<u64> { v.iter().rev().fold(GList::nil(), |l, &x| GList::cons(x, l)) };
        let layers = p[12..].chunks(11).rev().fold(GList::nil(), |l, x| GList::cons(nats(x), l));
        let got = uor_generate_q8::run(GBytes(weights.clone()), embed, p[2], layers, nats(dims), p[9] as i64, p[10] as i64, p[11] as i64, nats(&tokens), count);
        let Ok(list) = got else { panic!("wasm: the generator returned an error") };
        let made: Vec<u64> = (0..uor_generate_q8::length_list(list.clone())).map(|i| uor_generate_q8::index_list(list.clone(), i).unwrap()).collect();
        println!("wasm: tokens {}", made.iter().map(|t| t.to_string()).collect::<Vec<_>>().join(" "));
        say("tokens", &four(&made));
    }
    // Quant.Evidence.evidence: the saved memory after the whole prompt, then every final score, four bytes each. The
    // name in the saved memory is the model file's own address.
    let nats = |v: &[u64]| -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) };
    let layers = p[12..].chunks(11).rev().fold(List::nil(), |l, x| List::cons(nats(x), l));
    let name: Vec<u64> = whole.as_bytes().iter().map(|b| u64::from(*b)).collect();
    let got = run(Bytes(weights), embed, p[2], layers, nats(dims), p[9] as i64, p[10] as i64, p[11] as i64, nats(&name), nats(&tokens));
    let Ok(list) = got else { panic!("wasm: the evidence function returned an error") };
    let bytes: Vec<u8> = list.items().iter().map(|b| u8::try_from(*b).unwrap()).collect();
    let scores = dims[5] as usize * 4;
    assert!(bytes.len() > scores + 48, "wasm: no evidence was written ({} bytes): a number did not fit in 32 bits", bytes.len());
    let (memory, scores) = bytes.split_at(bytes.len() - scores);
    if mode != "x" { say("memory", memory); say("scores", scores); }
    if mode != "a" { say("planted", memory); }
    q8::summary();
    fast::summary();
}
