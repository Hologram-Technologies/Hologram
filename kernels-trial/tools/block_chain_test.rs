
// Appended to the generated uor_block_chain crate's src/lib.rs by CI. LexLean's generated sequence-layout rule
// (`run`) against the shared vectors: which lists of payload lengths are one object's chain.
#[cfg(test)]
mod block_chain_test {
    use super::*;

    fn list(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }

    #[test]
    fn chains_match_the_shared_vectors() {
        let path = std::env::var("BLOCK_VECTORS").expect("BLOCK_VECTORS names the vector lines");
        let (mut yes, mut no) = (0, 0);
        for line in std::fs::read_to_string(path).unwrap().lines() {
            let f: Vec<&str> = line.split(' ').collect();
            if f[0] != "chain" { continue; }
            let lengths: Vec<u64> = f[1].split(',').map(|n| n.parse().unwrap()).collect();
            let got: bool = run(list(&lengths)); // this root cannot fail, so the generated run returns a plain bool
            assert_eq!(got, f[2] == "1", "{line}");
            if got { yes += 1 } else { no += 1 }
        }
        assert!(yes >= 4 && no >= 4);
        println!("block chain: {yes} layouts accepted and {no} refused, as the shared vectors say");
    }
}
