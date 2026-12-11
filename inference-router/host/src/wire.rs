//! Provisional token record, five fields, 112 bytes:
//! previous link (32) | position (8, little-endian) | token (8) | address of the state before the step (32) | of the state after it (32).
//! A link is the BLAKE3 hash of a record. The format is a stand-in until the engine session settles its fields.

use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};

pub type Hash = [u8; 32];

pub fn hash(bytes: &[u8]) -> Hash { *blake3::hash(bytes).as_bytes() }

pub fn state_address(state: u64) -> Hash { hash(&state.to_le_bytes()) }

/// The link a reply starts from: it binds the chain to the request.
pub fn request_link(seed: u64, count: u64) -> Hash {
    let mut b = b"request".to_vec();
    b.extend_from_slice(&seed.to_le_bytes());
    b.extend_from_slice(&count.to_le_bytes());
    hash(&b)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Record { pub prev: Hash, pub position: u64, pub token: u64, pub state: Hash, pub after: Hash }

impl Record {
    pub fn bytes(&self) -> [u8; 112] {
        let mut b = [0u8; 112];
        b[..32].copy_from_slice(&self.prev);
        b[32..40].copy_from_slice(&self.position.to_le_bytes());
        b[40..48].copy_from_slice(&self.token.to_le_bytes());
        b[48..80].copy_from_slice(&self.state);
        b[80..].copy_from_slice(&self.after);
        b
    }
    pub fn parse(b: &[u8]) -> Option<Record> {
        if b.len() != 112 { return None; }
        Some(Record {
            prev: b[..32].try_into().ok()?,
            position: u64::from_le_bytes(b[32..40].try_into().ok()?),
            token: u64::from_le_bytes(b[40..48].try_into().ok()?),
            state: b[48..80].try_into().ok()?,
            after: b[80..].try_into().ok()?,
        })
    }
    pub fn link(&self) -> Hash { hash(&self.bytes()) }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Signed { pub record: Record, pub signature: Vec<u8> }

impl Signed {
    pub fn sign(record: Record, key: &SigningKey) -> Signed {
        Signed { record, signature: key.sign(&record.bytes()).to_bytes().to_vec() }
    }
    pub fn valid(&self, key: &VerifyingKey) -> bool {
        match <[u8; 64]>::try_from(self.signature.as_slice()) {
            Ok(s) => key.verify(&self.record.bytes(), &Signature::from_bytes(&s)).is_ok(),
            Err(_) => false,
        }
    }
    pub fn line(&self) -> String { format!("{} {}", hex(&self.record.bytes()), hex(&self.signature)) }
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
