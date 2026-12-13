
// Appended to the generated uor_softmax crate's src/lib.rs by CI. LexLean's generated softmax (`run`, scores and
// shares scaled by 2^16) against f64, and the pick of the largest share against the pick of the largest score.
#[cfg(test)]
mod softmax_test {
    use super::*;
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn vec(l: List<i64>) -> Vec<i64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }

    #[test]
    fn softmax_is_close_to_the_float() {
        let mut seed = 0x9e3779b97f4a7c15u64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; seed };
        let (mut worst, mut worst_sum, mut cases) = (0f64, 0i64, 0);
        for n in [1usize, 2, 3, 8, 64, 512] {
            for _ in 0..8 {
                // Scores from -8.0 to 8.0.
                let x: Vec<i64> = (0..n).map(|_| (next() % (16 * 65536)) as i64 - 8 * 65536).collect();
                let got = match run(list(&x)) { Ok(l) => vec(l), Err(_) => panic!("softmax: run returned an error") };
                let top = x.iter().cloned().fold(i64::MIN, i64::max) as f64 / 65536.0;
                let e: Vec<f64> = x.iter().map(|&v| (v as f64 / 65536.0 - top).exp()).collect();
                let sum: f64 = e.iter().sum();
                for (g, w) in got.iter().zip(&e) { worst = worst.max((*g as f64 - w / sum * 65536.0).abs()); }
                worst_sum = worst_sum.max((got.iter().sum::<i64>() - 65536).abs());
                let best = |v: &[i64]| v.iter().enumerate().fold(0, |b, (i, &s)| if s > v[b] { i } else { b });
                assert_eq!(x[best(&got)], x[best(&x)], "the largest share is at a largest score");
                cases += 1;
            }
        }
        println!("softmax: {cases} cases up to 512 scores, largest error {worst:.2} units of 2^-16, shares sum to 1 within {worst_sum} units");
        assert!(worst <= 8.0);
    }
}
