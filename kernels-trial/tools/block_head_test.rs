
// Appended to the generated crate's src/lib.rs by CI. LexLean's generated containers block header (`run`) against
// the DAG-CBOR rule written out in plain Rust: a map of one or two entries, the key "data", then a byte-string head.
#[cfg(test)]
mod block_head_test {
    use super::*;

    fn plain(n: u64, has_next: bool) -> Vec<u64> {
        let mut v: Vec<u64> = vec![if has_next { 0xa2 } else { 0xa1 }, 0x64, b'd' as u64, b'a' as u64, b't' as u64, b'a' as u64];
        if n < 24 { v.push(0x40 + n) }
        else if n < 256 { v.extend([0x58, n]) }
        else if n < 65536 { v.extend([0x59, n >> 8, n & 255]) }
        else { v.extend([0x5a, n >> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]) }
        v
    }

    #[test]
    fn block_head_matches() {
        let mut checked = 0;
        for n in [0u64, 1, 5, 23, 24, 200, 255, 256, 1701, 65535, 65536, 75712, 262143, 262144] {
            for has_next in [false, true] {
                let got = match run(n, has_next) { Ok(l) => l, Err(_) => panic!("block head: run returned an error") };
                let bytes: Vec<u64> = (0..length_list(got.clone())).map(|i| index_list(got.clone(), i).unwrap()).collect();
                assert_eq!(bytes, plain(n, has_next), "payload {n}, next {has_next}");
                checked += 1;
            }
        }
        println!("block head: {checked} headers equal the DAG-CBOR rule");
    }
}
