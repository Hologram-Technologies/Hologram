
// Appended to the generated uor_attend crate's src/lib.rs by CI. LexLean's generated one-head attention (`run`:
// a query, keys, values and a scale, all scaled by 2^16) against f64 scaled dot-product attention.
#[cfg(test)]
mod attend_test {
    use super::*;
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn lists(v: &[Vec<i64>]) -> List<List<i64>> { v.iter().rev().fold(List::nil(), |l, x| List::cons(list(x), l)) }
    fn vec(l: List<i64>) -> Vec<i64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }

    #[test]
    fn attention_is_close_to_the_float() {
        let mut seed = 0xd1b54a32d192ed03u64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; (seed % (4 * 65536)) as i64 - 2 * 65536 };
        let (mut worst, mut cases) = (0f64, 0);
        for (d, n) in [(2usize, 3usize), (8, 5), (16, 32), (64, 16)] {
            let scale = (65536.0 / (d as f64).sqrt()) as i64;
            let q: Vec<i64> = (0..d).map(|_| next()).collect();
            let keys: Vec<Vec<i64>> = (0..n).map(|_| (0..d).map(|_| next()).collect()).collect();
            let values: Vec<Vec<i64>> = (0..n).map(|_| (0..d).map(|_| next()).collect()).collect();
            let got = match run(list(&q), lists(&keys), lists(&values), scale) { Ok(l) => vec(l), Err(_) => panic!("attend: run returned an error") };
            let f = |v: i64| v as f64 / 65536.0;
            let s: Vec<f64> = keys.iter().map(|k| q.iter().zip(k).map(|(&a, &b)| f(a) * f(b)).sum::<f64>() / (d as f64).sqrt()).collect();
            let top = s.iter().cloned().fold(f64::MIN, f64::max);
            let e: Vec<f64> = s.iter().map(|v| (v - top).exp()).collect();
            let sum: f64 = e.iter().sum();
            assert_eq!(got.len(), d);
            for j in 0..d {
                let want: f64 = (0..n).map(|i| e[i] / sum * f(values[i][j])).sum();
                worst = worst.max((f(got[j]) - want).abs());
            }
            cases += 1;
        }
        println!("attend: {cases} cases up to 64 wide and 32 keys, largest error {worst:.5} (values within 2.0)");
        assert!(worst <= 0.01);
    }
}
