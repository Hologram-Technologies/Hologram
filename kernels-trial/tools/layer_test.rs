
// Appended to the generated uor_layer crate's src/lib.rs by CI. LexLean's generated transformer layer (`run`:
// RMSNorm, one-head attention over this position and the past ones, residual, RMSNorm, gated SiLU MLP, residual;
// everything scaled by 2^16) against the same layer in f64. A test of closeness, not a proof.
#[cfg(test)]
mod layer_test {
    use super::*;
    type M = Vec<Vec<i64>>;
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn lists(v: &M) -> List<List<i64>> { v.iter().rev().fold(List::nil(), |l, x| List::cons(list(x), l)) }
    fn vec(l: List<i64>) -> Vec<i64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }
    fn f(v: i64) -> f64 { v as f64 / 65536.0 }
    fn lin(w: &M, x: &[f64]) -> Vec<f64> { w.iter().map(|r| r.iter().zip(x).map(|(&a, &b)| f(a) * b).sum()).collect() }
    fn norm(x: &[f64]) -> Vec<f64> { let r = (x.iter().map(|v| v * v).sum::<f64>() / x.len() as f64).sqrt(); x.iter().map(|v| v / r).collect() }

    #[test]
    fn a_layer_is_close_to_the_float() {
        let mut seed = 0xa0761d6478bd642fu64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; (seed % 65536) as i64 - 32768 };
        let (mut worst, mut cases) = (0f64, 0);
        for (d, hidden, past) in [(4usize, 8usize, 0usize), (8, 16, 3), (16, 32, 7), (32, 64, 5)] {
            let mut m = |rows: usize, cols: usize| -> M { (0..rows).map(|_| (0..cols).map(|_| next()).collect()).collect() };
            let (wq, wk, wv, wo) = (m(d, d), m(d, d), m(d, d), m(d, d));
            let (gate, up, down) = (m(hidden, d), m(hidden, d), m(d, hidden));
            let (pk, pv) = (m(past, d), m(past, d));
            let x: Vec<i64> = (0..d).map(|_| 2 * next()).collect();
            let scale = (65536.0 / (d as f64).sqrt()) as i64;
            let got = match run(list(&x), lists(&wq), lists(&wk), lists(&wv), lists(&wo), lists(&gate), lists(&up), lists(&down), lists(&pk), lists(&pv), scale) {
                Ok(l) => vec(l), Err(_) => panic!("layer: run returned an error") };
            let xf: Vec<f64> = x.iter().map(|&v| f(v)).collect();
            let h = norm(&xf);
            let q = lin(&wq, &h);
            let mut keys = vec![lin(&wk, &h)]; keys.extend(pk.iter().map(|r| r.iter().map(|&v| f(v)).collect::<Vec<f64>>()));
            let mut vals = vec![lin(&wv, &h)]; vals.extend(pv.iter().map(|r| r.iter().map(|&v| f(v)).collect::<Vec<f64>>()));
            let s: Vec<f64> = keys.iter().map(|k| q.iter().zip(k).map(|(a, b)| a * b).sum::<f64>() / (d as f64).sqrt()).collect();
            let top = s.iter().cloned().fold(f64::MIN, f64::max);
            let e: Vec<f64> = s.iter().map(|v| (v - top).exp()).collect();
            let sum: f64 = e.iter().sum();
            let a: Vec<f64> = (0..d).map(|j| (0..keys.len()).map(|i| e[i] / sum * vals[i][j]).sum()).collect();
            let x1: Vec<f64> = xf.iter().zip(lin(&wo, &a)).map(|(a, b)| a + b).collect();
            let h2 = norm(&x1);
            let g: Vec<f64> = lin(&gate, &h2).iter().zip(lin(&up, &h2)).map(|(g, u)| g / (1.0 + (-g).exp()) * u).collect();
            let want: Vec<f64> = x1.iter().zip(lin(&down, &g)).map(|(a, b)| a + b).collect();
            assert_eq!(got.len(), d);
            for j in 0..d { worst = worst.max((f(got[j]) - want[j]).abs()); }
            cases += 1;
        }
        println!("layer: {cases} layers up to 32 wide, 64 hidden and 7 past positions, largest error {worst:.5} against f64");
        assert!(worst <= 0.02);
    }
}
