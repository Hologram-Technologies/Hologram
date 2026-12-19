#![allow(dead_code)]
//! A word's rule table, read from the LexLean model, which is its only source: the fields and their values, the
//! outcomes, the rules in order, the default and the guarantees Lean proves, in the shape the tests take
//! (`word`, `fields`, `outcomes`, `rules`, `otherwise`, `properties`). Written apart from `tools/model/words.mjs`,
//! so the two readers check each other.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

fn cap(s: &str) -> String {
    let mut c = s.chars();
    c.next().map(|f| f.to_uppercase().chain(c).collect()).unwrap_or_default()
}

fn text(hex: &str) -> String {
    let bytes: Vec<u8> = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex"))
        .collect();
    String::from_utf8(bytes).expect("UTF-8")
}

/// The `body:` line of the declaration named `name`.
fn body<'a>(source: &'a str, name: &str) -> &'a str {
    let at = source
        .find(&format!("  name: {name},\n"))
        .unwrap_or_else(|| panic!("the model has no {name}"));
    let line = source[at..]
        .lines()
        .find(|l| l.starts_with("  body: "))
        .unwrap_or_else(|| panic!("{name} has no body"));
    line["  body: ".len()..].trim_end_matches(',')
}

/// Every `<open><a><mid><b><close>` in `s`, with an optional `Module::` before `b`.
fn pairs(s: &str, open: &str, mid: &str, close: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut rest = s;
    while let Some(i) = rest.find(open) {
        rest = &rest[i + open.len()..];
        let Some(j) = rest.find(mid) else { break };
        let a = &rest[..j];
        let after = &rest[j + mid.len()..];
        let Some(k) = after.find(close) else { break };
        let b = after[..k].rsplit("::").next().unwrap();
        if !a.contains(['(', ')', ' ']) {
            out.push((a.to_string(), b.to_string()));
        }
    }
    out
}

fn last_const(s: &str, before: &str) -> String {
    let at = s.rfind(before).unwrap_or_else(|| panic!("no {before}"));
    let after = &s[at + before.len()..];
    after[..after.find(')').unwrap()].rsplit("::").next().unwrap().to_string()
}

pub fn table(root: &Path, word: &str) -> Value {
    let module = format!("Holospace{}", cap(word));
    let read = |name: &str| {
        std::fs::read_to_string(root.join(format!("../../model/network/hub/app/src/Hub/{name}.lex.tex")))
            .unwrap_or_else(|e| panic!("reading {name}: {e}"))
    };
    let model = read(&module);
    let proofs = read(&format!("{module}Proofs"));
    let structure = &model[model
        .find(&format!("  name: {}Request,\n", cap(word)))
        .expect("the request structure")..];
    let structure = &structure[..structure.find("\n}").unwrap()];
    let names: Vec<String> = pairs(structure, "{name: ", ", type: ", "}")
        .into_iter()
        .map(|(a, _)| a)
        .collect();
    assert!(!names.is_empty(), "{word} has no request fields");

    let mut meaning: HashMap<String, (String, String)> = HashMap::new();
    let fields: Vec<Value> = names
        .iter()
        .map(|name| {
            let parse = body(&model, &format!("{word}Parse{}", cap(name)));
            let values: Vec<String> = pairs(
                parse,
                "(prim equal value 0x",
                " : Bool) then (ctor Option.some [Nat] (",
                ")",
            )
            .into_iter()
            .map(|(hex, c)| {
                let v = text(&hex);
                meaning.insert(c, (name.clone(), v.clone()));
                v
            })
            .collect();
            json!({"name": name, "values": values})
        })
        .collect();
    let answers: Vec<(String, String)> = pairs(
        body(&model, &format!("{word}EncodeAnswer")),
        "(code =? (",
        ")) then 0x",
        " ",
    )
    .into_iter()
    .map(|(c, hex)| (c, text(&hex)))
    .collect();
    let outcome = |c: &str| {
        answers
            .iter()
            .find(|(k, _)| k == c)
            .unwrap_or_else(|| panic!("{word} answers {c}, which it does not encode"))
            .1
            .clone()
    };
    let when = |expr: &str| -> Vec<Value> {
        pairs(expr, "((project request ", ") =? (", ")")
            .into_iter()
            .map(|(f, c)| {
                let (field, value) = meaning
                    .get(&c)
                    .unwrap_or_else(|| panic!("{word} tests {f} against {c}"));
                assert_eq!(field, &f, "{word} tests {f} against {c}");
                json!({"field": field, "value": value})
            })
            .collect()
    };

    let judge = body(&model, &format!("{word}Judge"));
    let rules: Vec<Value> = pairs(judge, &format!("(if ({word}Rule"), " request) then (", ")")
        .into_iter()
        .enumerate()
        .map(|(i, (n, c))| {
            assert_eq!(n, (i + 1).to_string(), "{word}'s judge takes rule {n} at place {}", i + 1);
            json!({"when": when(body(&model, &format!("{word}Rule{n}"))), "then": outcome(&c)})
        })
        .collect();
    let otherwise = outcome(&last_const(judge, "else ("));

    let mut properties = Vec::new();
    let mut rest = proofs.as_str();
    let mark = format!("  name: {word}BreaksInv");
    while let Some(i) = rest.find(&mark) {
        rest = &rest[i + mark.len()..];
        let num = &rest[..rest.find(',').unwrap()];
        let expr = body(&proofs, &format!("{word}BreaksInv{num}"));
        let kind = if expr.contains("(not ((") && expr.contains("Judge request) =? (") && {
            let at = expr.rfind("(not ((").unwrap();
            expr[at..].contains("Judge request)")
        } {
            "always"
        } else {
            "never"
        };
        properties.push(json!({
            "id": format!("INV-{num}"),
            "kind": kind,
            "when": when(expr),
            "then": outcome(&last_const(expr, "Judge request) =? (")),
        }));
    }
    json!({"word": word, "fields": fields, "outcomes": answers.iter().map(|(_, v)| v.clone()).collect::<Vec<_>>(),
           "rules": rules, "otherwise": otherwise, "properties": properties})
}
