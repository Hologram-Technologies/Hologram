// Stand-in providers on 127.0.0.1, a router loop that only does what the exported decisions say.
use inference_router_host::provider::{engine_token, spawn, state_at, Conduct, Provider};
use inference_router_host::route::{run, Request};
use std::sync::atomic::Ordering;

const SEED: u64 = 20261211;
const COUNT: u64 = 12;

fn expected() -> Vec<u64> { (0..COUNT).map(|p| engine_token(state_at(SEED, p))).collect() }

fn ask(providers: &[Provider], private: bool, referee: bool) -> inference_router_host::route::Outcome {
    run(&Request { seed: SEED, count: COUNT, private, referee }, providers)
}

#[test]
fn two_honest_providers_agree_and_nothing_is_recomputed() {
    let out = ask(&[spawn(1, Conduct::Honest), spawn(2, Conduct::Honest)], false, true);
    assert_eq!(out.tokens, expected());
    assert!(out.labels.iter().all(|l| l == "checkable"), "agreement is not recomputation: {:?}", out.labels);
    assert_eq!((out.state.phase, out.state.provider, out.state.referees, out.own_steps), (2, 0, 0, 0));
    assert!(out.strikes.is_empty());
}

#[test]
fn a_liar_is_struck_on_its_own_signature_and_the_text_is_right() {
    let providers = [spawn(3, Conduct::LiesFrom(5)), spawn(4, Conduct::Honest)];
    let out = ask(&providers, false, true);
    assert_eq!(out.tokens, expected());
    assert_eq!(out.state.phase, 2);
    assert_eq!(out.state.referees, 1);
    assert_eq!(out.strikes.len(), 1);
    let strike = &out.strikes[0];
    assert_eq!(strike.provider, 0);
    assert!(strike.evidence.valid(&providers[0].key), "the evidence is the liar's own signed record");
    assert_eq!(strike.evidence.record.position, 5);
    assert_eq!(strike.own_token, expected()[5]);
    assert_ne!(strike.evidence.record.token_out, strike.own_token);
    assert_eq!(out.labels[5], "recomputed");
    assert!(out.labels.iter().enumerate().all(|(i, l)| i == 5 || l == "checkable"));
    assert_eq!(out.own_steps, 1, "the state before the step is fetched by its address, so one step settles it");
}

#[test]
fn a_reply_resumed_on_another_provider_equals_an_unbroken_one() {
    let whole = ask(&[spawn(5, Conduct::Honest)], false, true);
    let resumed = ask(&[spawn(6, Conduct::DropsAt(4)), spawn(7, Conduct::DropsAt(4)), spawn(8, Conduct::Honest)], false, true);
    assert_eq!(resumed.tokens, whole.tokens);
    assert_eq!(resumed.head, whole.head, "the chain does not name who served it");
    assert_eq!((resumed.state.phase, resumed.state.provider), (2, 1));
}

#[test]
fn the_same_request_gives_the_same_reply() {
    let a = ask(&[spawn(9, Conduct::Honest), spawn(10, Conduct::Honest)], false, true);
    let b = ask(&[spawn(11, Conduct::Honest), spawn(12, Conduct::Honest)], false, true);
    assert_eq!(a, b);
}

#[test]
fn a_private_prompt_reaches_no_provider() {
    let providers = [spawn(13, Conduct::Honest), spawn(14, Conduct::Honest)];
    let out = ask(&providers, true, true);
    assert_eq!(out.placed, "none");
    assert!(out.tokens.is_empty());
    std::thread::sleep(std::time::Duration::from_millis(100));
    assert!(providers.iter().all(|p| p.connections.load(Ordering::SeqCst) == 0));
}

#[test]
fn a_dropped_reply_with_nobody_left_fails_and_keeps_what_was_released() {
    let out = ask(&[spawn(15, Conduct::DropsAt(3))], false, true);
    assert_eq!(out.tokens, expected()[..3]);
    assert_eq!(out.state.phase, 3);
}

#[test]
fn a_difference_this_device_cannot_settle_releases_neither_and_strikes_nobody() {
    let out = ask(&[spawn(16, Conduct::LiesFrom(2)), spawn(17, Conduct::Honest)], false, false);
    assert_eq!(out.tokens, expected()[..2]);
    assert_eq!(out.state.phase, 3);
    assert!(out.strikes.is_empty());
    assert_eq!(out.own_steps, 0);
}

#[test]
fn a_third_provider_is_asked_when_two_differ_and_this_device_cannot_settle_it() {
    let out = ask(&[spawn(18, Conduct::LiesFrom(2)), spawn(19, Conduct::Honest), spawn(20, Conduct::Honest)], false, false);
    assert_eq!(out.tokens, expected());
    assert_eq!((out.state.phase, out.state.provider), (2, 1));
    assert!(out.strikes.is_empty());
}

#[test]
fn unsigned_records_are_never_released() {
    let out = ask(&[spawn(21, Conduct::Unsigned)], false, true);
    assert!(out.tokens.is_empty());
    assert_eq!(out.state.phase, 3);
}
