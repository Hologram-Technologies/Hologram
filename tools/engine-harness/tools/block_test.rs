
// Appended to the generated uor_block crate's src/lib.rs by CI. LexLean's generated whole-block assembly (`run`)
// against the shared vectors (tools/engine-harness/vectors/blocks.json, as lines in the file BLOCK_VECTORS names).
#[cfg(test)]
mod block_test {
    use super::*;

    fn hex(s: &str) -> Vec<u64> {
        if s == "-" { return Vec::new(); }
        (0..s.len() / 2).map(|i| u64::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap()).collect()
    }
    fn list(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }

    #[test]
    fn blocks_match_the_shared_vectors() {
        let path = std::env::var("BLOCK_VECTORS").expect("BLOCK_VECTORS names the vector lines");
        let mut checked = 0;
        for line in std::fs::read_to_string(path).unwrap().lines() {
            let f: Vec<&str> = line.split(' ').collect();
            if f[0] != "block" { continue; }
            let got = match run(list(&hex(f[1])), list(&hex(f[2]))) { Ok(l) => l, Err(_) => panic!("block: run returned an error") };
            let bytes: Vec<u64> = (0..length_list(got.clone())).map(|i| index_list(got.clone(), i).unwrap()).collect();
            assert_eq!(bytes, hex(f[3]), "{line}");
            checked += 1;
        }
        assert!(checked >= 4);
        println!("block: {checked} whole blocks equal the shared vectors");
    }
}
