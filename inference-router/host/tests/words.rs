// Generated from tools/specs/*.json: every example in the four rule tables, run through the exported Rust.
use inference_router_host::*;

#[test]
fn hub_compute_examples() {
    assert_eq!(hub_compute("recomputed fits ready ready open").as_deref(), Some("held"));
    assert_eq!(hub_compute("none fits ready ready open").as_deref(), Some("self"));
    assert_eq!(hub_compute("none none ready ready open").as_deref(), Some("exact"));
    assert_eq!(hub_compute("none none none ready open").as_deref(), Some("keyed"));
    assert_eq!(hub_compute("none none ready ready private").as_deref(), Some("none"));
    assert_eq!(hub_compute("none none none none open").as_deref(), Some("none"));
    assert_eq!(hub_compute("nonsense").as_deref(), Some("invalid"));
}

#[test]
fn hub_provider_examples() {
    assert_eq!(hub_provider("valid active current known indexed no equal").as_deref(), Some("admit"));
    assert_eq!(hub_provider("valid active current known indexed no pending").as_deref(), Some("wait"));
    assert_eq!(hub_provider("valid active current known indexed no differ").as_deref(), Some("refuse"));
    assert_eq!(hub_provider("bad active current known indexed no equal").as_deref(), Some("refuse"));
    assert_eq!(hub_provider("valid active fork known indexed no equal").as_deref(), Some("refuse"));
    assert_eq!(hub_provider("valid active current known indexed yes equal").as_deref(), Some("refuse"));
    assert_eq!(hub_provider("nonsense").as_deref(), Some("invalid"));
}

#[test]
fn hub_reply_examples() {
    assert_eq!(hub_reply("linked exact valid equal").as_deref(), Some("recomputed"));
    assert_eq!(hub_reply("linked exact valid differ").as_deref(), Some("strike"));
    assert_eq!(hub_reply("linked exact none differ").as_deref(), Some("refuse"));
    assert_eq!(hub_reply("linked exact valid absent").as_deref(), Some("checkable"));
    assert_eq!(hub_reply("linked exact none absent").as_deref(), Some("hold"));
    assert_eq!(hub_reply("linked other none absent").as_deref(), Some("unchecked"));
    assert_eq!(hub_reply("broken exact valid equal").as_deref(), Some("refuse"));
    assert_eq!(hub_reply("linked other valid equal").as_deref(), Some("refuse"));
    assert_eq!(hub_reply("nonsense").as_deref(), Some("invalid"));
}

#[test]
fn hub_stream_examples() {
    assert_eq!(hub_stream("link release left able").as_deref(), Some("release"));
    assert_eq!(hub_stream("link hold left able").as_deref(), Some("wait"));
    assert_eq!(hub_stream("differ release left able").as_deref(), Some("referee"));
    assert_eq!(hub_stream("differ release left unable").as_deref(), Some("resume"));
    assert_eq!(hub_stream("differ release none unable").as_deref(), Some("fail"));
    assert_eq!(hub_stream("gone release left able").as_deref(), Some("resume"));
    assert_eq!(hub_stream("gone release none able").as_deref(), Some("fail"));
    assert_eq!(hub_stream("link strike left able").as_deref(), Some("resume"));
    assert_eq!(hub_stream("end release none unable").as_deref(), Some("finish"));
    assert_eq!(hub_stream("silence release none able").as_deref(), Some("wait"));
    assert_eq!(hub_stream("nonsense").as_deref(), Some("invalid"));
}

const START: State = State { released: 0, provider: 0, phase: 0, referees: 0 };

fn play(events: &[&str]) -> State {
    events.iter().fold(START, |s, e| step(s, e).expect("a step"))
}

#[test]
fn honest_reply_releases_every_link() {
    let s = play(&["link release left able", "link release left able", "link release left able", "end release left able"]);
    assert_eq!(s, State { released: 3, provider: 0, phase: 2, referees: 0 });
}

#[test]
fn struck_provider_is_replaced_and_no_text_is_lost() {
    let s = play(&["link release left able", "link strike left able", "link release left able", "end release left able"]);
    assert_eq!(s, State { released: 2, provider: 1, phase: 2, referees: 0 });
}

#[test]
fn differing_links_go_to_the_referee_and_release_nothing() {
    let s = play(&["link release left able", "differ release left able"]);
    assert_eq!(s, State { released: 1, provider: 0, phase: 1, referees: 1 });
}

#[test]
fn a_dropped_provider_with_none_left_fails_and_stays_failed() {
    let s = play(&["link release none able", "gone release none able", "link release none able"]);
    assert_eq!(s, State { released: 1, provider: 0, phase: 3, referees: 0 });
}

#[test]
fn a_finished_reply_ignores_later_links() {
    let s = play(&["link release left able", "end release left able", "link release left able"]);
    assert_eq!(s, State { released: 1, provider: 0, phase: 2, referees: 0 });
}
