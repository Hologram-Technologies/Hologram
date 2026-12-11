
// Appended to the generated crate's src/lib.rs by CI. Test code only: it uses floats to state what the weight means,
// and checks LexLean's generated integer decoder (`run`) against that. Not part of any engine.
#[cfg(test)]
mod decoder_test {
    use super::*;

    fn bytes(v: Vec<u8>) -> Bytes { Bytes(std::rc::Rc::from(v)) }

    // Rust's own f32 reads the pattern.
    fn value(bits: u64) -> f64 { f32::from_bits(bits as u32) as f64 }

    // The value times 2^q, truncated toward zero; zero for a non-finite pattern; None when too large to compare.
    fn want(bits: u64, q: i32) -> Option<i64> {
        let v = value(bits);
        if !v.is_finite() { return Some(0); }
        let s = v * (2f64).powi(q);
        if s.abs() < 4.0e18 { Some(s.trunc() as i64) } else { None }
    }

    #[test]
    fn decoder_matches() {
        let patterns: Vec<u64> = (0..=u32::MAX as u64).step_by(32749).chain([0u64, 1, 0x007f_ffff, 0x0080_0000, 0x3f80_0000, 0x3dcc_cccd, 0x7f7f_ffff, 0x7f80_0000, 0x7fc0_0000, 0x8000_0000, 0x8000_0001, 0xbf80_0000, 0xff7f_ffff, 0xff80_0000, 0xffff_ffff]).collect();
        let mut raw = Vec::with_capacity(patterns.len() * 4);
        for &p in &patterns { raw.extend_from_slice(&p.to_le_bytes()[..4]); }
        let b = bytes(raw);
        for q in [0, 24, 149] {
            let (mut same, mut large) = (0usize, 0usize);
            for (i, &p) in patterns.iter().enumerate() {
                match want(p, q) {
                    None => large += 1,
                    Some(w) => match run(b.clone(), i as u64, q as u64) {
                        Ok(got) => { assert_eq!(got, w, "pattern {p:#x} at q={q}"); same += 1; }
                        Err(_) => panic!("decoder: run returned an error for pattern {p:#x} at q={q}"),
                    },
                }
            }
            println!("f32 decoder q={q}: {same} of {} patterns equal the reference; {large} too large to compare", patterns.len());
        }
    }

    // Real weights: HOLO_WEIGHTS names a file of F32 tensor bytes that CI fetched through holohub.io.
    #[test]
    fn real_weights_match() {
        let Ok(path) = std::env::var("HOLO_WEIGHTS") else {
            println!("f32 decoder, real weights: skipped, HOLO_WEIGHTS is not set");
            return;
        };
        let raw = std::fs::read(&path).expect("the weights file");
        let (n, q) = (raw.len() / 4, 16);
        let b = bytes(raw.clone());
        let mut same = 0usize;
        for i in 0..n {
            let mut le = [0u8; 8];
            le[..4].copy_from_slice(&raw[i * 4..(i + 1) * 4]);
            let p = u64::from_le_bytes(le);
            if let Some(w) = want(p, q) {
                match run(b.clone(), i as u64, q as u64) {
                    Ok(got) => { assert_eq!(got, w, "value {i}, pattern {p:#x}"); same += 1; }
                    Err(_) => panic!("decoder: run returned an error for value {i}, pattern {p:#x}"),
                }
            }
        }
        println!("f32 decoder, real weights through holohub: {same} of {n} values equal the reference at q={q}");
        assert_eq!(same, n, "every real weight is finite and small enough to compare");
    }
}
