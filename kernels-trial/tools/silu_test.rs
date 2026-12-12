
// Appended to the generated uor_silu crate's src/lib.rs by CI. LexLean's generated SiLU (`run`, values scaled by
// 2^16) against f64: x / (1 + e^-x). A test of closeness, not a proof; the bound asserted is 32 units of 2^-16
// (0.0005): the first CI run measured 20.62 over -12 to 12, the sigmoid's error multiplied by x.
#[cfg(test)]
mod silu_test {
    use super::*;
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn vec(l: List<i64>) -> Vec<i64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }

    #[test]
    fn silu_is_close_to_the_float() {
        // -12.0 to 12.0 in steps of 1/64.
        let xs: Vec<i64> = (-768..=768).map(|k| k * 1024).collect();
        let got = match run(list(&xs)) { Ok(l) => vec(l), Err(_) => panic!("silu: run returned an error") };
        let mut worst = 0f64;
        for (&x, &g) in xs.iter().zip(&got) {
            let f = x as f64 / 65536.0;
            let want = f / (1.0 + (-f).exp()) * 65536.0;
            worst = worst.max((g as f64 - want).abs());
        }
        println!("silu: {} values from -12 to 12, largest error {worst:.2} units of 2^-16", xs.len());
        assert!(worst <= 32.0);
    }
}
