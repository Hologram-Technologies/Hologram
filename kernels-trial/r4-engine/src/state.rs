//! The engine's conversation state as bytes, so a shared start of a prompt is saved once and fetched by its κ
//! instead of being computed again. Every value is written by the LexLean rule `State.Bytes::littleEndian v k`
//! (kernels-trial/lexlean-dot/src/State/Bytes.lex.tex): k bytes, lowest first. Signed values are their two's
//! complement bit pattern. The tests below assert the byte vectors that rule's proofs fix.
//!
//! Layout: "UORKV01\0"; u32 layer count; u32 token count, then each token as u32; per layer: u32 sequence
//! length, then k_i16, k_scales, k_sig128, v_i16, v_scales, each as a u32 count followed by its values
//! (i16 in 2 bytes, i32 in 4, each 128-bit signature as two u64 in 8). The per-turn text spans R4 keeps for its
//! own chat reuse are not saved; a loaded state starts with none.

use lexlean_r4_wasm::holo_geometric_runtime::HoloPrefixKvCache;

const MAGIC: &[u8; 8] = b"UORKV01\0";

/// `State.Bytes::littleEndian v k`.
fn little_endian(out: &mut Vec<u8>, mut v: u64, k: usize) {
    for _ in 0..k {
        out.push((v % 256) as u8);
        v /= 256;
    }
}

fn count(out: &mut Vec<u8>, n: usize) {
    little_endian(out, n as u64, 4);
}

pub fn save(kv: &HoloPrefixKvCache, context: &[u32]) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(MAGIC);
    count(&mut out, kv.seq_len.len());
    count(&mut out, context.len());
    for &t in context {
        little_endian(&mut out, u64::from(t), 4);
    }
    for l in 0..kv.seq_len.len() {
        count(&mut out, kv.seq_len[l]);
        count(&mut out, kv.k_i16[l].len());
        for &x in &kv.k_i16[l] { little_endian(&mut out, u64::from(x as u16), 2); }
        count(&mut out, kv.k_scales[l].len());
        for &x in &kv.k_scales[l] { little_endian(&mut out, u64::from(x as u32), 4); }
        count(&mut out, kv.k_sig128[l].len());
        for s in &kv.k_sig128[l] { little_endian(&mut out, s[0], 8); little_endian(&mut out, s[1], 8); }
        count(&mut out, kv.v_i16[l].len());
        for &x in &kv.v_i16[l] { little_endian(&mut out, u64::from(x as u16), 2); }
        count(&mut out, kv.v_scales[l].len());
        for &x in &kv.v_scales[l] { little_endian(&mut out, u64::from(x as u32), 4); }
    }
    out
}

struct Reader<'a> { b: &'a [u8], at: usize }

impl Reader<'_> {
    /// The inverse of `little_endian`: k bytes, lowest first.
    fn take(&mut self, k: usize) -> Option<u64> {
        let s = self.b.get(self.at..self.at + k)?;
        self.at += k;
        Some(s.iter().rev().fold(0u64, |v, &x| v * 256 + u64::from(x)))
    }
    fn len(&mut self) -> Option<usize> { self.take(4).map(|v| v as usize) }
}

/// Restores what `save` wrote, into a cache of `n_layers`; None if the bytes are not a whole state for it.
pub fn load(bytes: &[u8], n_layers: usize) -> Option<(HoloPrefixKvCache, Vec<u32>)> {
    if bytes.get(..8)? != MAGIC { return None; }
    let mut r = Reader { b: bytes, at: 8 };
    if r.len()? != n_layers { return None; }
    let n = r.len()?;
    let context = (0..n).map(|_| r.take(4).map(|v| v as u32)).collect::<Option<Vec<_>>>()?;
    let mut kv = HoloPrefixKvCache::default();
    kv.reset(n_layers);
    kv.tokens = context.clone();
    for l in 0..n_layers {
        kv.seq_len[l] = r.len()?;
        let n = r.len()?; kv.k_i16[l] = (0..n).map(|_| r.take(2).map(|v| v as u16 as i16)).collect::<Option<_>>()?;
        let n = r.len()?; kv.k_scales[l] = (0..n).map(|_| r.take(4).map(|v| v as u32 as i32)).collect::<Option<_>>()?;
        let n = r.len()?; kv.k_sig128[l] = (0..n).map(|_| Some([r.take(8)?, r.take(8)?])).collect::<Option<_>>()?;
        let n = r.len()?; kv.v_i16[l] = (0..n).map(|_| r.take(2).map(|v| v as u16 as i16)).collect::<Option<_>>()?;
        let n = r.len()?; kv.v_scales[l] = (0..n).map(|_| r.take(4).map(|v| v as u32 as i32)).collect::<Option<_>>()?;
    }
    if r.at != bytes.len() { return None; }
    Some((kv, context))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_are_the_lexlean_rule() {
        // State.BytesProofs: sixteen_bits_low_first, minus_one_in_sixteen_bits, thirty_two_bits_low_first.
        let mut o = Vec::new(); little_endian(&mut o, 4660, 2); assert_eq!(o, [52, 18]);
        let mut o = Vec::new(); little_endian(&mut o, u64::from(-1i16 as u16), 2); assert_eq!(o, [255, 255]);
        let mut o = Vec::new(); little_endian(&mut o, 305_419_896, 4); assert_eq!(o, [120, 86, 52, 18]);
    }

    #[test]
    fn a_state_comes_back_whole() {
        let mut kv = HoloPrefixKvCache::default();
        kv.reset(2);
        kv.tokens = vec![7, 8];
        kv.seq_len = vec![2, 2];
        kv.k_i16 = vec![vec![-1, 2, i16::MIN, i16::MAX], vec![0; 4]];
        kv.k_scales = vec![vec![-5, 6], vec![i32::MIN, i32::MAX]];
        kv.k_sig128 = vec![vec![[u64::MAX, 1], [2, 3]], vec![[0, 0], [9, 9]]];
        kv.v_i16 = vec![vec![3; 4], vec![-3; 4]];
        kv.v_scales = vec![vec![1, 2], vec![3, 4]];
        let bytes = save(&kv, &[7, 8]);
        let (back, ctx) = load(&bytes, 2).unwrap();
        assert_eq!(ctx, vec![7, 8]);
        assert_eq!((back.tokens, back.seq_len, back.k_i16, back.k_scales, back.k_sig128, back.v_i16, back.v_scales),
            (kv.tokens, kv.seq_len, kv.k_i16, kv.k_scales, kv.k_sig128, kv.v_i16, kv.v_scales));
        assert!(load(&bytes[..bytes.len() - 1], 2).is_none(), "a cut state is refused");
        assert!(load(&bytes, 3).is_none(), "a state for another layer count is refused");
    }
}
