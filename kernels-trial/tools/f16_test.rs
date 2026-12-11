
// Appended to the generated crate's src/lib.rs by CI. Test code only: it uses floats to state what the weight means,
// and checks LexLean's generated integer decoder (`run`) against that. Not part of any engine.
#[cfg(test)]
mod decoder_test {
    use super::*;

    fn bytes(v: Vec<u8>) -> Bytes { Bytes(std::rc::Rc::from(v)) }

    // Rust has no stable f16, so the reference restates IEEE half precision in floats (independent code, same rule).
    fn value(bits: u64) -> f64 {
        let sign = if bits >> 15 == 1 { -1.0 } else { 1.0 };
        let (e, f) = (((bits >> 10) & 31) as i32, (bits & 1023) as f64);
        if e == 31 { f64::NAN } else if e == 0 { sign * f * (2f64).powi(-24) } else { sign * (1024.0 + f) * (2f64).powi(e - 25) }
    }

    // The value times 2^q, truncated toward zero; zero for a non-finite pattern; None when too large to compare.
    fn want(bits: u64, q: i32) -> Option<i64> {
        let v = value(bits);
        if !v.is_finite() { return Some(0); }
        let s = v * (2f64).powi(q);
        if s.abs() < 4.0e18 { Some(s.trunc() as i64) } else { None }
    }

    #[test]
    fn decoder_matches() {
        let patterns: Vec<u64> = (0..65536u64).collect();
        let mut raw = Vec::with_capacity(patterns.len() * 2);
        for &p in &patterns { raw.extend_from_slice(&p.to_le_bytes()[..2]); }
        let b = bytes(raw);
        for q in [0, 16, 24] {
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
            println!("f16 decoder q={q}: {same} of {} patterns equal the reference; {large} too large to compare", patterns.len());
        }
    }
}
