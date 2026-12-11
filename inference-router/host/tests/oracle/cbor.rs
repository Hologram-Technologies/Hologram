//! The small part of canonical DAG-CBOR that a containers block and a wrapped record need:
//! unsigned numbers, text, bytes, links (tag 42) and maps with text keys, sorted by length then bytes.

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Value { Uint(u64), Text(String), Bytes(Vec<u8>), Link([u8; 32]), Map(Vec<(String, Value)>) }

/// CIDv1, dag-cbor, BLAKE3-256, before the 32-byte digest.
const CID_HEAD: [u8; 4] = [0x01, 0x71, 0x1e, 0x20];

fn head(major: u8, n: u64, out: &mut Vec<u8>) {
    let m = major << 5;
    match n {
        0..=23 => out.push(m | n as u8),
        24..=0xff => { out.push(m | 24); out.push(n as u8); }
        0x100..=0xffff => { out.push(m | 25); out.extend_from_slice(&(n as u16).to_be_bytes()); }
        0x1_0000..=0xffff_ffff => { out.push(m | 26); out.extend_from_slice(&(n as u32).to_be_bytes()); }
        _ => { out.push(m | 27); out.extend_from_slice(&n.to_be_bytes()); }
    }
}

pub fn encode(value: &Value) -> Vec<u8> { let mut out = vec![]; put(value, &mut out); out }

fn put(value: &Value, out: &mut Vec<u8>) {
    match value {
        Value::Uint(n) => head(0, *n, out),
        Value::Bytes(b) => { head(2, b.len() as u64, out); out.extend_from_slice(b); }
        Value::Text(t) => { head(3, t.len() as u64, out); out.extend_from_slice(t.as_bytes()); }
        Value::Link(digest) => {
            out.extend_from_slice(&[0xd8, 0x2a]);
            head(2, 37, out);
            out.push(0);
            out.extend_from_slice(&CID_HEAD);
            out.extend_from_slice(digest);
        }
        Value::Map(entries) => {
            let mut sorted: Vec<&(String, Value)> = entries.iter().collect();
            sorted.sort_by(|a, b| (a.0.len(), a.0.as_bytes()).cmp(&(b.0.len(), b.0.as_bytes())));
            head(5, sorted.len() as u64, out);
            for (k, v) in sorted { head(3, k.len() as u64, out); out.extend_from_slice(k.as_bytes()); put(v, out); }
        }
    }
}

/// Reads one value that fills `bytes` exactly and is in canonical form: anything that would encode differently is refused.
pub fn decode(bytes: &[u8]) -> Option<Value> {
    let mut at = 0;
    let value = take(bytes, &mut at, 0)?;
    (at == bytes.len() && encode(&value) == bytes).then_some(value)
}

fn number(bytes: &[u8], at: &mut usize) -> Option<(u8, u64)> {
    let first = *bytes.get(*at)?;
    *at += 1;
    let width = match first & 31 { n @ 0..=23 => return Some((first >> 5, n as u64)), 24 => 1, 25 => 2, 26 => 4, 27 => 8, _ => return None };
    let raw = bytes.get(*at..*at + width)?;
    *at += width;
    Some((first >> 5, raw.iter().fold(0u64, |n, b| (n << 8) | *b as u64)))
}

fn slice<'a>(bytes: &'a [u8], at: &mut usize, n: u64) -> Option<&'a [u8]> {
    let end = at.checked_add(usize::try_from(n).ok()?)?;
    let s = bytes.get(*at..end)?;
    *at = end;
    Some(s)
}

fn take(bytes: &[u8], at: &mut usize, depth: u8) -> Option<Value> {
    if depth > 4 { return None; }
    if bytes.get(*at..*at + 2) == Some(&[0xd8, 0x2a]) {
        *at += 2;
        let (major, n) = number(bytes, at)?;
        let s = slice(bytes, at, n)?;
        if major != 2 || s.len() != 37 || s[0] != 0 || s[1..5] != CID_HEAD { return None; }
        return Some(Value::Link(s[5..].try_into().ok()?));
    }
    let (major, n) = number(bytes, at)?;
    match major {
        0 => Some(Value::Uint(n)),
        2 => Some(Value::Bytes(slice(bytes, at, n)?.to_vec())),
        3 => Some(Value::Text(String::from_utf8(slice(bytes, at, n)?.to_vec()).ok()?)),
        5 => {
            let mut entries = vec![];
            for _ in 0..n {
                let Value::Text(k) = take(bytes, at, depth + 1)? else { return None };
                if entries.iter().any(|(seen, _)| *seen == k) { return None; }
                entries.push((k, take(bytes, at, depth + 1)?));
            }
            Some(Value::Map(entries))
        }
        _ => None,
    }
}

/// A containers block with no continuation: `{ data: payload }`.
pub fn block(payload: &[u8]) -> Vec<u8> { encode(&Value::Map(vec![("data".into(), Value::Bytes(payload.to_vec()))])) }

/// The payload of a block with no continuation.
#[allow(dead_code)]
pub fn payload(block: &[u8]) -> Option<Vec<u8>> {
    match decode(block)? {
        Value::Map(mut e) if e.len() == 1 && e[0].0 == "data" => match e.remove(0).1 { Value::Bytes(b) if b.len() <= 262144 => Some(b), _ => None },
        _ => None,
    }
}

/// A structured record as one block: `{ data: canonical DAG-CBOR of value }`.
pub fn wrap(value: &Value) -> Vec<u8> { block(&encode(value)) }

#[allow(dead_code)]
pub fn unwrap(block: &[u8]) -> Option<Value> { decode(&payload(block)?) }
