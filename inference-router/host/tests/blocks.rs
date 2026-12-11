// Two checks on the bytes the LexLean models produce.
// First, a hand-written encoder kept here only as an oracle agrees with the Storage session's block vectors.
// Second, the models' blocks equal what that oracle builds for the same values, so models and vectors agree too.
#[path = "oracle/cbor.rs"]
mod cbor;
use cbor::{block, decode, encode, wrap, Value};
use inference_router_host::wire::{hex, judge, model_link, name, request_link, state_address, state_block, state_of, unhex, Record};

#[test]
fn the_oracle_agrees_with_the_shared_vectors() {
    let b = block(b"abc");
    assert_eq!(hex(&b), "a1646461746143616263");
    assert_eq!(hex(&name(&b)), "7185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553");
    assert_eq!(hex(&block(b"")), "a1646461746140");
    for (n, head) in [(23usize, "a1646461746157"), (24, "a164646174615818"), (256, "a16464617461590100"), (262144, "a164646174615a00040000")] {
        assert!(hex(&block(&vec![0u8; n])).starts_with(head), "{n}");
    }
    let value = Value::Map(vec![("kind".into(), Value::Text("example/1".into())), ("n".into(), Value::Uint(1))]);
    assert_eq!(hex(&wrap(&value)), "a1646461746153a2616e01646b696e64696578616d706c652f31");
    assert_eq!(hex(&name(&wrap(&value))), "40867caadc21eb2b7822165fd36d45c9b0ede7db26e27f9904dba96ccc1718f5");
    let digest: [u8; 32] = unhex("7185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553").unwrap().try_into().unwrap();
    let linked = encode(&Value::Map(vec![("next".into(), Value::Link(digest)), ("data".into(), Value::Bytes(b"x".to_vec()))]));
    assert_eq!(hex(&linked), "a264646174614178646e657874d82a58250001711e207185648956a1a98ca6e20bafe13ef6733880347cb22be31f107ec662ba1af553");
    assert!(decode(&unhex("a164646174615803616263").unwrap()).is_none(), "a length not in shortest form");
}

fn text(s: &str) -> Value { Value::Text(s.into()) }

fn oracle_record(r: &Record) -> Vec<u8> {
    wrap(&Value::Map(vec![
        ("kind".into(), text("draft.inference.token/0")), ("prev".into(), Value::Link(r.prev)), ("model".into(), Value::Link(r.model)),
        ("position".into(), Value::Uint(r.position)), ("token_in".into(), Value::Uint(r.token_in)), ("token_out".into(), Value::Uint(r.token_out)),
        ("rule".into(), text("greedy")), ("state_before".into(), Value::Link(r.state_before)), ("state_after".into(), Value::Link(r.state_after)),
    ]))
}

fn sample(position: u64, token_in: u64, token_out: u64) -> Record {
    Record { prev: [1; 32], model: model_link(), position, token_in, token_out, state_before: state_address(5), state_after: state_address(6) }
}

#[test]
fn the_model_and_the_oracle_build_the_same_record_block() {
    // Numbers on both sides of every change of width in the encoding.
    for n in [0u64, 1, 23, 24, 255, 256, 65535, 65536, 4_294_967_295] {
        for r in [sample(n, 3, 99), sample(7, n, 99), sample(7, 3, n)] {
            let b = r.block();
            assert_eq!(hex(&b), hex(&oracle_record(&r)), "{n}");
            assert_eq!(Record::parse(&b), Some(r));
        }
    }
}

#[test]
fn the_model_and_the_oracle_build_the_same_objects() {
    assert_eq!(hex(&state_block(5)), hex(&block(&5u64.to_le_bytes())));
    assert_eq!(state_of(&state_block(200)), Some(200));
    let model = wrap(&Value::Map(vec![("kind".into(), text("draft.inference.model/0")), ("name".into(), text("stand-in"))]));
    assert_eq!(model_link(), name(&model));
    for (seed, count) in [(0u64, 1u64), (250, 12), (70000, 300)] {
        let request = wrap(&Value::Map(vec![
            ("kind".into(), text("draft.inference.request/0")), ("model".into(), Value::Link(model_link())),
            ("seed".into(), Value::Uint(seed)), ("count".into(), Value::Uint(count)),
        ]));
        assert_eq!(request_link(seed, count), name(&request), "{seed} {count}");
    }
}

#[test]
fn only_a_block_the_model_would_produce_is_read() {
    let r = sample(7, 3, 99);
    let b = r.block();
    for i in 0..b.len() {
        let mut bent = b.clone();
        bent[i] ^= 1;
        let read = Record::parse(&bent);
        assert!(read.is_none() || read.as_ref().map(|x| x.block()) == Some(bent), "byte {i}");
    }
    assert!(Record::parse(&b[..b.len() - 1]).is_none());
    assert!(Record::parse(&[&b[..], &[0]].concat()).is_none());
    assert!(state_of(&b).is_none());
}

#[test]
fn the_judge_model_labels_a_record_from_the_facts() {
    let r = sample(7, 3, 99);
    let (head, state) = ([1u8; 32], state_address(5));
    let own_same = Some((99, state_address(6)));
    assert_eq!(judge(&r, true, &head, 7, &state, 3, None), Some(("checkable", "release")));
    assert_eq!(judge(&r, true, &head, 7, &state, 3, own_same), Some(("recomputed", "release")));
    assert_eq!(judge(&r, false, &head, 7, &state, 3, own_same), Some(("recomputed", "release")));
    assert_eq!(judge(&r, true, &head, 7, &state, 3, Some((98, state_address(6)))), Some(("strike", "strike")));
    assert_eq!(judge(&r, true, &head, 7, &state, 3, Some((99, state_address(7)))), Some(("strike", "strike")));
    assert_eq!(judge(&r, false, &head, 7, &state, 3, Some((98, state_address(6)))), Some(("refuse", "refuse")));
    assert_eq!(judge(&r, false, &head, 7, &state, 3, None), Some(("hold", "hold")));
    // A record that does not continue the chain is refused whatever else holds.
    assert_eq!(judge(&r, true, &[2; 32], 7, &state, 3, own_same), Some(("refuse", "refuse")));
    assert_eq!(judge(&r, true, &head, 8, &state, 3, own_same), Some(("refuse", "refuse")));
    assert_eq!(judge(&r, true, &head, 7, &state_address(9), 3, own_same), Some(("refuse", "refuse")));
    assert_eq!(judge(&r, true, &head, 7, &state, 4, own_same), Some(("refuse", "refuse")));
}
