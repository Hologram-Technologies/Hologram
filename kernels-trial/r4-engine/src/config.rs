//! Reads the integers a model's `config.json` gives, with integer arithmetic only.
//!
//! A field's value is taken as its JSON text. Whole numbers are read digit by digit. Decimals such as
//! `rms_norm_eps: 1e-06` become fixed point by the rule of the LexLean definition `Config.Digits::fixedPoint`
//! (kernels-trial/lexlean-dot/src/Config/Digits.lex.tex): round(m * 2^p / 10^k) = (m * 2^p + 10^k / 2) / 10^k,
//! which is also R4's own rule. Defaults are R4's, for a field the config leaves out.

/// The raw JSON text of a top-level field's value: a number, `null`, `true` or `false`.
fn raw<'a>(json: &'a str, key: &str) -> Option<&'a str> {
    let needle = ["\"", key, "\""].concat();
    let mut from = 0;
    while let Some(at) = json[from..].find(&needle) {
        let after = from + at + needle.len();
        let rest = json[after..].trim_start();
        if let Some(rest) = rest.strip_prefix(':') {
            let rest = rest.trim_start();
            let end = rest.find(|c: char| c == ',' || c == '}' || c == ']' || c.is_whitespace()).unwrap_or(rest.len());
            return Some(&rest[..end]);
        }
        from = after;
    }
    None
}

fn whole(json: &str, key: &str) -> Option<u64> {
    let s = raw(json, key)?;
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let mut v: u64 = 0;
    for b in s.bytes() {
        v = v.checked_mul(10)?.checked_add(u64::from(b - b'0'))?;
    }
    Some(v)
}

/// A non-negative decimal (`123`, `1.5`, `1e-06`, `1E+6`) scaled by 2^p and rounded to the nearest integer.
fn fixed(json: &str, key: &str, p: u32) -> Option<u64> {
    let s = raw(json, key)?.strip_prefix('+').unwrap_or(raw(json, key)?);
    let (mant, exp) = match s.find(['e', 'E']) {
        Some(at) => {
            let e = &s[at + 1..];
            let (neg, digits) = match e.as_bytes().first()? {
                b'-' => (true, &e[1..]),
                b'+' => (false, &e[1..]),
                _ => (false, e),
            };
            if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) || digits.len() > 3 {
                return None;
            }
            let mut v: i32 = 0;
            for b in digits.bytes() {
                v = v * 10 + i32::from(b - b'0');
            }
            (&s[..at], if neg { -v } else { v })
        }
        None => (s, 0),
    };
    let mut m: u128 = 0;
    let mut k: i32 = 0;
    let mut frac = false;
    let mut any = false;
    for b in mant.bytes() {
        match b {
            b'.' if !frac => frac = true,
            b'0'..=b'9' => {
                m = m.checked_mul(10)?.checked_add(u128::from(b - b'0'))?;
                if frac {
                    k += 1;
                }
                any = true;
            }
            _ => return None,
        }
    }
    if !any {
        return None;
    }
    let shift = exp - k;
    let scaled = m.checked_shl(p)?;
    if shift >= 0 {
        let mut out = scaled;
        for _ in 0..shift {
            out = out.checked_mul(10)?;
        }
        u64::try_from(out).ok()
    } else {
        let n = (-shift) as u32;
        if n > 30 {
            return Some(0);
        }
        let den = 10u128.pow(n);
        u64::try_from((scaled + den / 2) / den).ok()
    }
}

/// The geometry `HfRepoHoloStreamCompiler::from_parts` takes, in its order.
pub fn geometry(json: &str) -> Option<[u64; 11]> {
    let d_model = whole(json, "hidden_size")?;
    let n_heads = whole(json, "num_attention_heads")?;
    let head_dim = whole(json, "head_dim").or_else(|| d_model.checked_div(n_heads)).unwrap_or(128);
    Some([
        whole(json, "vocab_size")?,
        d_model,
        whole(json, "num_hidden_layers")?,
        n_heads,
        whole(json, "num_key_value_heads").unwrap_or(n_heads),
        head_dim,
        whole(json, "intermediate_size")?,
        fixed(json, "rms_norm_eps", 48).unwrap_or(281_474_977),
        fixed(json, "rope_theta", 0).unwrap_or(1_000_000),
        whole(json, "bos_token_id").unwrap_or(151_643),
        whole(json, "eos_token_id").unwrap_or(151_645),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn qwen3_config_reads_as_r4_reads_it() {
        let cfg = r#"{"hidden_size": 1024, "num_attention_heads": 16, "num_key_value_heads": 8, "head_dim": 128,
            "num_hidden_layers": 28, "intermediate_size": 3072, "vocab_size": 151936, "rms_norm_eps": 1e-06,
            "rope_theta": 1000000, "bos_token_id": 151643, "eos_token_id": 151645, "torch_dtype": "bfloat16"}"#;
        let g = geometry(cfg).unwrap();
        assert_eq!(g, [151936, 1024, 28, 16, 8, 128, 3072, 281_474_977, 1_000_000, 151643, 151645]);
        assert_eq!(fixed(r#"{"x": 0.5}"#, "x", 4), Some(8));
        assert_eq!(fixed(r#"{"x": 1.5E+2}"#, "x", 0), Some(150));
    }
}
