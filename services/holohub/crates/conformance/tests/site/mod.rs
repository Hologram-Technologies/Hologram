#![allow(dead_code)]
//! What Hub.Site and Hub.Kernel say, read from the LexLean model, which is their only source: a screen's JSON (the
//! bytes the kernel answers request `03 nn` with), and the dispositions the kernel's route table gives an operation.

use serde_json::Value;
use std::collections::BTreeSet;
use std::path::Path;

fn hub(root: &Path, module: &str) -> String {
    std::fs::read_to_string(root.join(format!("../../model/network/hub/app/src/Hub/{module}.lex.tex")))
        .unwrap_or_else(|e| panic!("reading {module}: {e}"))
}

/// The `body:` line of the declaration named `name`.
fn body(source: &str, name: &str) -> String {
    let at = source
        .find(&format!("  name: {name},\n"))
        .unwrap_or_else(|| panic!("the model has no {name}"));
    let line = source[at..]
        .lines()
        .find(|l| l.starts_with("  body: "))
        .unwrap_or_else(|| panic!("{name} has no body"));
    line["  body: ".len()..].trim_end_matches(',').to_string()
}

/// The bytes a `Bytes` body spells: its string and hex literals, joined in order, as the appends join them.
fn bytes_of(body: &str) -> Vec<u8> {
    let mut out = Vec::new();
    let b = body.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'"' {
            let mut j = i + 1;
            while b[j] != b'"' {
                j += if b[j] == b'\\' { 2 } else { 1 };
            }
            let s: String = serde_json::from_str(&body[i..=j]).expect("a LexLean string reads as a JSON string");
            out.extend_from_slice(s.as_bytes());
            i = j + 1;
        } else if body[i..].starts_with("0x") && (i == 0 || !b[i - 1].is_ascii_alphanumeric()) {
            let mut j = i + 2;
            while j < b.len() && b[j].is_ascii_hexdigit() {
                j += 1;
            }
            out.extend((i + 2..j).step_by(2).map(|k| u8::from_str_radix(&body[k..k + 2], 16).unwrap()));
            i = j;
        } else {
            i += 1;
        }
    }
    out
}

/// The screen `name` (screenHome, screenDocs, ...) as the JSON the kernel serves.
pub fn screen(root: &Path, name: &str) -> Value {
    let bytes = bytes_of(&body(&hub(root, "Site"), name));
    serde_json::from_slice(&bytes).unwrap_or_else(|e| panic!("{name} is not JSON: {e}"))
}

/// The operation number of a route the docs screen's surface lists: its place in that list.
pub fn op_of(root: &Path, methods: &[&str], path: &str) -> usize {
    let docs = screen(root, "screenDocs");
    docs["surface"]
        .as_array()
        .expect("the surface")
        .iter()
        .position(|r| r[1] == path && r[0].as_array().unwrap().iter().map(|m| m.as_str().unwrap()).eq(methods.iter().copied()))
        .unwrap_or_else(|| panic!("the surface has no {methods:?} {path}"))
}

/// The kernel's route table, `routeRows`: each row is an operation, the repository kinds and methods it covers, and
/// its answer (1 resolve, 2 index, 3 relay); `readAnswer` gives 0, no such route, to anything no row covers.
pub fn route_rows(root: &Path) -> Vec<(usize, Vec<usize>, Vec<usize>, usize)> {
    let b = body(&hub(root, "Kernel"), "routeRows");
    let nats = |field: &str, row: &str| -> Vec<usize> {
        let at = row.find(&format!("{field} := ")).unwrap_or_else(|| panic!("a row has no {field}")) + field.len() + 4;
        let list = &row[at..row[at..].find("(nil Nat)").unwrap() + at];
        list.split("(cons ").skip(1).map(|n| n.trim().parse().unwrap()).collect()
    };
    let one = |field: &str, row: &str| -> usize {
        let at = row.find(&format!("{field} := ")).unwrap_or_else(|| panic!("a row has no {field}")) + field.len() + 4;
        row[at..].split(|c: char| !c.is_ascii_digit()).next().unwrap().parse().unwrap()
    };
    let rows: Vec<_> = b
        .split("(record RouteRow {")
        .skip(1)
        .map(|r| {
            let r = &r[..r.find('}').unwrap()];
            (one("op", r), nats("kinds", r), nats("methods", r), one("answer", r))
        })
        .collect();
    assert!(!rows.is_empty(), "the route table has no rows");
    rows
}

/// Every answer the route table gives operation `op`, over every method and kind (1 resolve, 2 index, 3 relay).
pub fn dispositions(root: &Path, op: usize) -> BTreeSet<u64> {
    let answers: BTreeSet<u64> = route_rows(root).into_iter().filter(|r| r.0 == op).map(|r| r.3 as u64).collect();
    assert!(!answers.is_empty(), "the route table has no operation {op}");
    answers
}
