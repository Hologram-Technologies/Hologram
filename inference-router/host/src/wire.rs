//! Token records and the objects they name. Every byte of them is produced and read by the Rust that
//! LexLean exported from the TokenRecord model; this file only lays fields out for it and hashes and signs the result.

use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};

pub type Hash = [u8; 32];

/// The name of a block: BLAKE3 of its bytes.
pub fn name(block: &[u8]) -> Hash { *blake3::hash(block).as_bytes() }

/// An object's block from its input, through the LexLean-exported TokenRecord.object.
pub fn object_of(input: &[u8]) -> Vec<u8> { object(input) }

fn object(input: &[u8]) -> Vec<u8> {
    uor_token_object::run(uor_token_object::Bytes::lit(input)).expect("no overflow").octets().to_vec()
}

/// The block holding a stand-in state: its eight bytes as a one-block chain.
pub fn state_block(state: u64) -> Vec<u8> { object(&[&[0u8][..], &state.to_le_bytes()].concat()) }

/// A state is named by the first block of the chain holding its bytes.
pub fn state_address(state: u64) -> Hash { name(&state_block(state)) }

/// The stand-in state inside a block, for a block the model would itself produce.
pub fn state_of(block: &[u8]) -> Option<u64> {
    let state = u64::from_le_bytes(block.get(block.len().checked_sub(8)?..)?.try_into().ok()?);
    (state_block(state) == block).then_some(state)
}

/// The stand-in model, as an object with a name.
pub fn model_link() -> Hash { name(&object(&[1])) }

/// The request as an object. A reply's first record names it as `prev`, which binds the chain to the request.
pub fn request_link(seed: u64, count: u64) -> Hash {
    name(&object(&[&[2u8][..], &model_link(), &(seed as u32).to_be_bytes(), &(count as u32).to_be_bytes()].concat()))
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Record {
    pub prev: Hash, pub model: Hash, pub position: u64, pub token_in: u64, pub token_out: u64,
    pub state_before: Hash, pub state_after: Hash,
}

impl Record {
    /// The fixed layout the model takes and gives: four links, then three numbers of four bytes.
    pub fn layout(&self) -> Vec<u8> {
        [&self.prev[..], &self.model, &self.state_before, &self.state_after,
         &(self.position as u32).to_be_bytes(), &(self.token_in as u32).to_be_bytes(), &(self.token_out as u32).to_be_bytes()].concat()
    }
    pub fn block(&self) -> Vec<u8> {
        uor_token_encode::run(uor_token_encode::Bytes::lit(&self.layout())).expect("no overflow").octets().to_vec()
    }
    /// Reads a record from its block. The model takes only a block it would itself produce.
    pub fn parse(bytes: &[u8]) -> Option<Record> {
        let out = uor_token_decode::run(uor_token_decode::Bytes::lit(bytes)).ok()?;
        let l = out.octets();
        if l.len() != 140 { return None; }
        let four = |i: usize| u32::from_be_bytes(l[i..i + 4].try_into().expect("four bytes")) as u64;
        Some(Record {
            prev: l[..32].try_into().ok()?, model: l[32..64].try_into().ok()?, state_before: l[64..96].try_into().ok()?,
            state_after: l[96..128].try_into().ok()?, position: four(128), token_in: four(132), token_out: four(136),
        })
    }
    pub fn link(&self) -> Hash { name(&self.block()) }
}

pub const LABELS: [&str; 6] = ["recomputed", "checkable", "unchecked", "hold", "refuse", "strike"];
pub const VERDICTS: [&str; 4] = ["release", "hold", "refuse", "strike"];

/// What this device's own run of the step gave: the token, and the address of the state after it.
pub type Own = Option<(u64, Hash)>;

/// The Judge model's answer for one record: its label and its verdict.
/// The facts are the chain's head, position, expected state and last token, whether the signature holds, and this device's own run.
pub fn judge(record: &Record, signed: bool, head: &Hash, position: u64, expected: &Hash, last: u64, own: Own) -> Option<(&'static str, &'static str)> {
    let mut input = record.layout();
    input.push(if signed { 0 } else { 1 });
    input.extend_from_slice(head);
    input.extend_from_slice(&(position as u32).to_be_bytes());
    input.extend_from_slice(expected);
    input.extend_from_slice(&(last as u32).to_be_bytes());
    input.extend_from_slice(&model_link());
    if let Some((token, after)) = own {
        input.extend_from_slice(&(token as u32).to_be_bytes());
        input.extend_from_slice(&after);
    }
    let out = uor_judge_record::run(uor_judge_record::Bytes::lit(&input)).ok()?;
    match out.octets() {
        [label, verdict] => Some((LABELS.get(*label as usize)?, VERDICTS.get(*verdict as usize)?)),
        _ => None,
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Signed { pub record: Record, pub signature: Vec<u8> }

impl Signed {
    pub fn sign(record: Record, key: &SigningKey) -> Signed {
        let signature = key.sign(&record.block()).to_bytes().to_vec();
        Signed { record, signature }
    }
    pub fn valid(&self, key: &VerifyingKey) -> bool {
        match <[u8; 64]>::try_from(self.signature.as_slice()) {
            Ok(s) => key.verify(&self.record.block(), &Signature::from_bytes(&s)).is_ok(),
            Err(_) => false,
        }
    }
    pub fn line(&self) -> String { format!("{} {}", hex(&self.record.block()), hex(&self.signature)) }
    pub fn parse(line: &str) -> Option<Signed> {
        let (r, s) = line.trim().split_once(' ')?;
        Some(Signed { record: Record::parse(&unhex(r)?)?, signature: unhex(s)? })
    }
}

pub fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{x:02x}")).collect() }

pub fn unhex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 { return None; }
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok()).collect()
}
