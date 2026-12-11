// The Storage session's block vectors (kappa-block-vectors.json), so this encoder and theirs agree byte for byte.
use inference_router_host::cbor::{block, decode, encode, payload, unwrap, wrap, Value};
use inference_router_host::wire::{hex, model_link, name, state_address, unhex, Record, RULE};

#[test]
fn a_block_of_abc_has_the_shared_bytes_and_name() {
    let b = block(b"abc");
    assert_eq!(hex(&b), "a1646461746143616263");
    assert_eq!(hex(&name(&b)), "7185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553");
    assert_eq!(hex(&block(b"")), "a1646461746140");
    assert_eq!(payload(&b).as_deref(), Some(&b"abc"[..]));
}

#[test]
fn block_heads_use_the_shortest_length() {
    for (n, head) in [(23usize, "a1646461746157"), (24, "a164646174615818"), (256, "a16464617461590100"), (262144, "a164646174615a00040000")] {
        assert!(hex(&block(&vec![0u8; n])).starts_with(head), "{n}");
    }
}

#[test]
fn a_wrapped_record_has_the_shared_bytes_and_name() {
    let value = Value::Map(vec![("kind".into(), Value::Text("example/1".into())), ("n".into(), Value::Uint(1))]);
    assert_eq!(hex(&encode(&value)), "a2616e01646b696e64696578616d706c652f31");
    let b = wrap(&value);
    assert_eq!(hex(&b), "a1646461746153a2616e01646b696e64696578616d706c652f31");
    assert_eq!(hex(&name(&b)), "40867caadc21eb2b7822165fd36d45c9b0ede7db26e27f9904dba96ccc1718f5");
    // Decoding gives the entries in their canonical order, shortest key first.
    assert_eq!(unwrap(&b).map(|v| encode(&v)), Some(encode(&value)));
}

#[test]
fn a_link_is_tag_42_over_the_cid_bytes() {
    let digest: [u8; 32] = unhex("7185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553").unwrap().try_into().unwrap();
    let b = encode(&Value::Map(vec![("next".into(), Value::Link(digest)), ("data".into(), Value::Bytes(b"x".to_vec()))]));
    assert_eq!(hex(&b), "a264646174614178646e657874d82a58250001711e207185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553");
}

#[test]
fn bytes_not_in_canonical_form_are_refused() {
    assert!(decode(&unhex("a1646461746143616263").unwrap()).is_some());
    assert!(decode(&unhex("a164646174615803616263").unwrap()).is_none(), "a length not in shortest form");
    assert!(decode(&unhex("a2646e657874016464617461f6").unwrap()).is_none(), "keys out of order, and a null");
    assert!(decode(&unhex("a164646174614361626300").unwrap()).is_none(), "a byte after the value");
}

#[test]
fn a_token_record_survives_its_own_block_and_nothing_else_parses() {
    let r = Record {
        prev: [1; 32], model: model_link(), position: 7, token_in: 3, token_out: 99, rule: RULE.into(),
        state_before: state_address(5), state_after: state_address(6),
    };
    let b = r.block();
    assert_eq!(Record::parse(&b), Some(r.clone()));
    let mut bent = b.clone();
    *bent.last_mut().unwrap() ^= 1;
    assert_ne!(Record::parse(&bent), Some(r));
    assert!(b.len() < 400, "one small block a token: {}", b.len());
}
