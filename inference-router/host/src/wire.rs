//! The token record, with the fields the engine session suggested, as one wrapped containers record:
//! kind, prev, model, position, token_in, token_out, rule, state_before, state_after.
//! Every name is the BLAKE3 hash of a block's bytes, carried as a link. The `kind` strings are placeholders.

use crate::cbor::{block, unwrap, wrap, Value};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};

pub type Hash = [u8; 32];

pub const TOKEN_KIND: &str = "draft.inference.token/0";
pub const RULE: &str = "greedy";

/// The name of a block: BLAKE3 of its bytes.
pub fn name(block: &[u8]) -> Hash { *blake3::hash(block).as_bytes() }

/// The block holding a stand-in state: its eight bytes as a one-block chain.
pub fn state_block(state: u64) -> Vec<u8> { block(&state.to_le_bytes()) }

/// A state is named by the first block of the chain holding its bytes.
pub fn state_address(state: u64) -> Hash { name(&state_block(state)) }

/// The stand-in model, as an object with a name.
pub fn model_link() -> Hash {
    name(&wrap(&Value::Map(vec![("kind".into(), Value::Text("draft.inference.model/0".into())), ("name".into(), Value::Text("stand-in".into()))])))
}

/// The request as an object. A reply's first record names it as `prev`, which binds the chain to the request.
pub fn request_link(seed: u64, count: u64) -> Hash {
    name(&wrap(&Value::Map(vec![
        ("kind".into(), Value::Text("draft.inference.request/0".into())),
        ("model".into(), Value::Link(model_link())),
        ("seed".into(), Value::Uint(seed)),
        ("count".into(), Value::Uint(count)),
    ])))
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Record {
    pub prev: Hash, pub model: Hash, pub position: u64, pub token_in: u64, pub token_out: u64,
    pub rule: String, pub state_before: Hash, pub state_after: Hash,
}

impl Record {
    pub fn block(&self) -> Vec<u8> {
        wrap(&Value::Map(vec![
            ("kind".into(), Value::Text(TOKEN_KIND.into())),
            ("prev".into(), Value::Link(self.prev)),
            ("model".into(), Value::Link(self.model)),
            ("position".into(), Value::Uint(self.position)),
            ("token_in".into(), Value::Uint(self.token_in)),
            ("token_out".into(), Value::Uint(self.token_out)),
            ("rule".into(), Value::Text(self.rule.clone())),
            ("state_before".into(), Value::Link(self.state_before)),
            ("state_after".into(), Value::Link(self.state_after)),
        ]))
    }
    /// Reads a record from its block. Only a block that this code would itself produce for the record is taken.
    pub fn parse(bytes: &[u8]) -> Option<Record> {
        let Value::Map(entries) = unwrap(bytes)? else { return None };
        let get = |k: &str| entries.iter().find(|(key, _)| key == k).map(|(_, v)| v.clone());
        let link = |k: &str| match get(k) { Some(Value::Link(h)) => Some(h), _ => None };
        let uint = |k: &str| match get(k) { Some(Value::Uint(n)) => Some(n), _ => None };
        let text = |k: &str| match get(k) { Some(Value::Text(t)) => Some(t), _ => None };
        if text("kind")? != TOKEN_KIND { return None; }
        let record = Record {
            prev: link("prev")?, model: link("model")?, position: uint("position")?, token_in: uint("token_in")?,
            token_out: uint("token_out")?, rule: text("rule")?, state_before: link("state_before")?, state_after: link("state_after")?,
        };
        (record.block() == bytes).then_some(record)
    }
    pub fn link(&self) -> Hash { name(&self.block()) }
    /// Whether this record is the next one after a chain whose head, position, state and last token are given.
    pub fn follows(&self, head: &Hash, position: u64, state: &Hash, last_token: u64) -> bool {
        self.prev == *head && self.position == position && self.state_before == *state
            && self.token_in == last_token && self.model == model_link() && self.rule == RULE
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
