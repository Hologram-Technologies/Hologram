// Shared by tokens_test.rs, chat_test.rs and decoded_test.rs (CI appends one of them after this file to the generated
// crate). Reads what tokenizer_data.py wrote into TOKENIZER_DATA.
#[cfg(test)]
#[allow(dead_code)]
mod tokenizer_data {
    use super::*;
    pub fn nats(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    pub fn vec(l: List<u64>) -> Vec<u64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }
    pub fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }
    pub fn show(bytes: &[u64]) -> String { String::from_utf8_lossy(&bytes.iter().map(|&b| b as u8).collect::<Vec<u8>>()).into_owned() }
    pub fn dir() -> Option<String> { std::env::var("TOKENIZER_DATA").ok() }
    pub fn read(name: &str) -> String { std::fs::read_to_string(format!("{}/{name}", dir().unwrap())).unwrap() }
    pub fn vocab() -> (List<List<u64>>, Vec<Vec<u64>>) {
        let rows: Vec<Vec<u64>> = read("vocab.txt").lines().map(numbers).collect();
        (rows.iter().rev().fold(List::nil(), |l, r| List::cons(nats(r), l)), rows)
    }
    pub fn ranges() -> List<List<u64>> {
        let rows: Vec<Vec<u64>> = read("ranges.txt").lines().map(numbers).collect();
        rows.iter().rev().fold(List::nil(), |l, r| List::cons(nats(r), l))
    }
    pub fn counts() -> (u64, Vec<u64>) { let c = read("count.txt"); let mut l = c.lines(); (numbers(l.next().unwrap())[0], numbers(l.next().unwrap())) }
    pub enum Case { Text(Vec<u64>, Vec<u64>), Chat(Vec<u64>, Vec<Vec<u64>>, Vec<u64>) }
    pub fn cases() -> Vec<Case> {
        let (mut out, mut roles, mut msgs, mut text): (Vec<Case>, Option<Vec<u64>>, Vec<Vec<u64>>, Option<Vec<u64>>) = (vec![], None, vec![], None);
        for line in read("cases.txt").lines() {
            let (tag, rest) = line.split_at(1);
            match tag {
                "T" => text = Some(numbers(rest)),
                "C" => { roles = Some(numbers(rest)); msgs.clear(); }
                "M" => msgs.push(numbers(rest)),
                "E" => match (text.take(), roles.take()) {
                    (Some(t), _) => out.push(Case::Text(t, numbers(rest))),
                    (None, Some(r)) => out.push(Case::Chat(r, std::mem::take(&mut msgs), numbers(rest))),
                    _ => {}
                },
                _ => {}
            }
        }
        out
    }
    pub fn on_a_large_stack(f: impl FnOnce() + Send + 'static) {
        std::thread::Builder::new().stack_size(8 << 30).spawn(f).unwrap().join().unwrap();
    }
}
