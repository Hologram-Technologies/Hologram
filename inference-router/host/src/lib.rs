//! Thin, content-blind wrapper over the Rust that LexLean exported from the proved models.
//! Every decision is made by the exported code; this file only moves bytes and numbers.

macro_rules! word {
    ($name:ident, $krate:ident) => {
        /// Asks the word; `None` when the exported code reports overflow.
        pub fn $name(request: &str) -> Option<String> {
            let out = $krate::run($krate::Bytes::lit(request.as_bytes())).ok()?;
            String::from_utf8(out.octets().to_vec()).ok()
        }
    };
}
word!(hub_compute, uor_hub_compute);
word!(hub_provider, uor_hub_provider);
word!(hub_reply, uor_hub_reply);
word!(hub_stream, uor_hub_stream);
word!(hub_local, uor_hub_local);
word!(hub_key, uor_hub_key);

/// A reply in flight, as the Router model has it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct State { pub released: u64, pub provider: u64, pub phase: u64, pub referees: u64 }

pub const ANSWERS: [&str; 6] = ["release", "wait", "resume", "referee", "finish", "fail"];

/// The Router model's four functions applied to the state for one answer of the stream word. Overflow fails the reply.
pub fn apply(state: State, answer: u8) -> State {
    let code = answer as u64;
    let failed = State { phase: 3, ..state };
    let (Ok(released), Ok(provider), Ok(referees)) = (
        uor_router_released::run(state.released, state.phase, code),
        uor_router_provider::run(state.provider, state.phase, code),
        uor_router_referees::run(state.referees, state.phase, code),
    ) else { return failed };
    State { released, provider, phase: uor_router_phase::run(state.phase, code), referees }
}

/// One step of the Router model: the stream word's answer applied to the state.
pub fn step(state: State, request: &str) -> Option<State> {
    let answer = hub_stream(request)?;
    let code = ANSWERS.iter().position(|a| *a == answer)? as u64;
    Some(State {
        released: uor_router_released::run(state.released, state.phase, code).ok()?,
        provider: uor_router_provider::run(state.provider, state.phase, code).ok()?,
        phase: uor_router_phase::run(state.phase, code),
        referees: uor_router_referees::run(state.referees, state.phase, code).ok()?,
    })
}

pub mod wire;
pub mod provider;
pub mod route;
pub mod exact;
pub mod fill;
pub mod hub;
pub mod serve;
pub mod onebutton;
pub mod chats;
pub mod compute;
pub mod keys;
pub mod connect;

/// The stand-in engine step, as LexLean exported it from the StandIn model.
pub fn stand_in_state(state: u64) -> u64 { uor_standin_state::run(state).expect("no overflow below 251 * 109 + 89") }
pub fn stand_in_token(state: u64) -> u64 { uor_standin_token::run(state) }
