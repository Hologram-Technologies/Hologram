// Found by the load runs: a liar, a provider that drops and honest ones together. The text must still be the engine's.
use inference_router_host::provider::{engine_token, spawn, state_at, Conduct};
use inference_router_host::route::{run, Request};

#[test]
fn a_liar_beside_a_provider_that_drops_is_still_caught() {
    for (name, ps) in [("liar, dropper, honest, honest", vec![spawn(73, Conduct::LiesFrom(9)), spawn(74, Conduct::DropsAt(6)), spawn(75, Conduct::Honest), spawn(76, Conduct::Honest)]),
                       ("liar, dropper, honest", vec![spawn(82, Conduct::LiesFrom(9)), spawn(83, Conduct::DropsAt(6)), spawn(84, Conduct::Honest)]),
                       ("dropper, liar, honest", vec![spawn(85, Conduct::DropsAt(3)), spawn(86, Conduct::LiesFrom(9)), spawn(87, Conduct::Honest)]),
                       ("dropper, honest, honest", vec![spawn(79, Conduct::DropsAt(6)), spawn(80, Conduct::Honest), spawn(81, Conduct::Honest)])] {
        let out = run(&Request { seed: 5, count: 16, private: false, referee: true }, &ps);
        let want: Vec<u64> = (0..16).map(|p| engine_token(state_at(5, p))).collect();
        println!("{name}: phase {} referees {} strikes {} labels {:?}", out.state.phase, out.state.referees, out.strikes.len(), out.labels);
        assert_eq!(out.tokens, want, "{name}");
        assert_eq!(out.state.phase, 2, "{name}");
        if name.contains("liar") { assert_eq!(out.strikes.len(), 1, "{name}: the liar is struck"); assert_eq!(out.labels[9], "recomputed", "{name}"); }
    }
}
