// Every request of every word: the rust-core judge and the rust-std dispatch, each held to the rule table.
use holospace_projection_gate_core::{cases, dispatch, judge, REASONS};

#[test]
fn the_certified_crates_equal_the_rule_table_on_every_request() {
    let text = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../cases.txt")).expect("cases.txt beside the gate (vectors.py)");
    let all = cases(&text);
    assert!(all.len() >= 60, "{} cases: too few to be every request", all.len());
    for (word, labels, line, reason) in &all {
        if let Some(labels) = labels {
            let want = REASONS.iter().position(|r| r == reason).expect("a reason of the list") as u64;
            assert_eq!(judge(word, labels), Some(want), "rust-core judge, {word} {labels:?}");
        }
        assert_eq!(dispatch(word, line.as_bytes()).as_deref(), Some(reason.as_bytes()), "rust-std dispatch, {word} \"{line}\"");
    }
}
