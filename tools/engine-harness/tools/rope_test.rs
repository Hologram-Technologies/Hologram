
// Appended to the generated uor_rope crate's src/lib.rs by CI. LexLean's generated rotary position rotation (`run`:
// the low and high halves of a vector, a position and the width, values scaled by 2^16) against f64 with
// frequencies base^(-2j/d), for the bases 10,000 and 1,000,000. A test of closeness, not a proof. Frequencies and the turn reduction are
// carried at 30 fractional bits: at 16 the error reached 0.17 by position 4096 (first CI measurement).
#[cfg(test)]
mod rope_test {
    use super::*;
    fn list(v: &[i64]) -> List<i64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn vec(l: List<i64>) -> Vec<i64> { (0..length_list(l.clone())).map(|i| index_list(l.clone(), i).unwrap()).collect() }

    #[test]
    fn rotation_is_close_to_the_float() {
        let mut seed = 0xe7037ed1a0b428dbu64;
        let mut next = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; (seed % (4 * 65536)) as i64 - 2 * 65536 };
        for limit in [16i64, 256, 4096, 131072] {
            let mut worst = 0f64;
            for (d, base, spread) in [(4usize, 1e4, 19_779_055_341), (64, 1e4, 19_779_055_341), (128, 1e4, 19_779_055_341), (128, 1e6, 29_668_583_012)] {
                let half = d / 2;
                let lo: Vec<i64> = (0..half).map(|_| next()).collect();
                let hi: Vec<i64> = (0..half).map(|_| next()).collect();
                for pos in [0, 1, 2, limit / 4, limit / 2, limit - 1] {
                    let got = match run(list(&lo), list(&hi), pos, d as i64, spread) { Ok(l) => vec(l), Err(_) => panic!("rope: run returned an error") };
                    assert_eq!(got.len(), d);
                    for j in 0..half {
                        let t = pos as f64 * f64::powf(base, -2.0 * j as f64 / d as f64);
                        let (a, b) = (lo[j] as f64 / 65536.0, hi[j] as f64 / 65536.0);
                        worst = worst.max((got[j] as f64 / 65536.0 - (a * t.cos() - b * t.sin())).abs());
                        worst = worst.max((got[half + j] as f64 / 65536.0 - (b * t.cos() + a * t.sin())).abs());
                    }
                }
            }
            println!("rope: positions below {limit}, widths 4 to 128, largest error {worst:.5} (values within 2.0)");
            assert!(worst <= 0.01);
        }
    }
}
