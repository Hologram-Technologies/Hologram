/// Test stage, hand-written edge: the stand-in provider's saved state. Feeds the given tokens through Quant.Resume's
/// savedAfter (the generated `run`) and writes the state bytes. Name: the model's 32-byte name, as hex.
pub mod tool {
    use super::*;
    fn nats(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }
    pub fn main(a: Vec<String>) {
        std::thread::Builder::new().stack_size(8 << 30).spawn(move || save(a)).unwrap().join().unwrap();
    }
    fn save(a: Vec<String>) {
        let (dir, out, name) = (&a[1], &a[2], &a[3]);
        let tokens: Vec<u64> = a[4].split(',').map(|n| n.parse().unwrap()).collect();
        let name: Vec<u64> = (0..32).map(|i| u64::from_str_radix(&name[2 * i..2 * i + 2], 16).unwrap()).collect();
        let layout: Vec<String> = std::fs::read_to_string(format!("{dir}/layout.txt")).unwrap().lines().map(String::from).collect();
        let start = numbers(&layout[0])[0] as usize;
        let file = std::fs::read(format!("{dir}/qwen.gguf")).unwrap();
        let w = Bytes(std::rc::Rc::from(&file[start..]));
        drop(file);
        let c: Vec<i64> = layout[3].split_whitespace().map(|n| n.parse().unwrap()).collect();
        let layers = layout[5..].iter().rev().fold(List::nil(), |l, x| List::cons(nats(&numbers(x)), l));
        let t = std::time::Instant::now();
        match run(w, numbers(&layout[1])[0], numbers(&layout[1])[1], layers, nats(&numbers(&layout[2])), c[0], c[1], c[2], nats(&name), nats(&tokens)) {
            Ok(l) => {
                let bytes: Vec<u8> = l.items().iter().map(|b| *b as u8).collect();
                std::fs::write(out, &bytes).unwrap();
                println!("saved {} positions as {} bytes in {} ms", tokens.len(), bytes.len(), t.elapsed().as_millis());
            }
            Err(_) => { eprintln!("the engine refused: a number did not fit"); std::process::exit(1); }
        }
    }
}
