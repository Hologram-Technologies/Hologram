//! The router loop. It gathers facts (hashes, signatures, its own run of a step), asks the exported
//! decisions what to do, and does it. It decides nothing itself.

use crate::provider::{engine_state, engine_token, Provider};
use crate::wire::{hex, name, request_link, state_address, unhex, Hash, Signed};
use crate::{hub_compute, hub_reply, hub_stream, step, State};
use std::io::{BufRead, BufReader, Lines, Write};
use std::net::TcpStream;

pub struct Request { pub seed: u64, pub count: u64, pub private: bool, pub referee: bool }

/// A provider's own signed record that this device's run of the same step contradicts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Strike { pub provider: usize, pub evidence: Signed, pub own_token: u64 }

#[derive(Debug, PartialEq, Eq)]
pub struct Outcome {
    pub tokens: Vec<u64>,
    pub labels: Vec<String>,
    pub head: Hash,
    pub state: State,
    pub strikes: Vec<Strike>,
    /// Engine steps this device ran itself.
    pub own_steps: u64,
    /// Where the compute word placed the request.
    pub placed: String,
}

struct Feed { provider: usize, lines: Lines<BufReader<TcpStream>> }

enum Heard { Link(Signed), End, Gone }

fn open(providers: &[Provider], provider: usize, request: &Request, from: u64, prev: &Hash) -> Option<Feed> {
    let mut stream = TcpStream::connect(providers[provider].address).ok()?;
    writeln!(stream, "GEN {} {} {} {}", request.seed, request.count, from, hex(prev)).ok()?;
    Some(Feed { provider, lines: BufReader::new(stream).lines() })
}

/// Asks a provider for a state by its address. Only bytes that hash to the address are taken.
fn fetch(providers: &[Provider], provider: usize, address: &Hash) -> Option<u64> {
    let mut stream = TcpStream::connect(providers[provider].address).ok()?;
    writeln!(stream, "GET {}", hex(address)).ok()?;
    let mut line = String::new();
    BufReader::new(stream).read_line(&mut line).ok()?;
    let block = unhex(line.trim())?;
    if name(&block) != *address { return None; }
    Some(u64::from_le_bytes(crate::cbor::payload(&block)?.try_into().ok()?))
}

fn hear(feed: &mut Feed) -> Heard {
    match feed.lines.next() {
        Some(Ok(line)) if line.trim() == "END" => Heard::End,
        Some(Ok(line)) => Signed::parse(&line).map(Heard::Link).unwrap_or(Heard::Gone),
        _ => Heard::Gone,
    }
}

pub fn run(request: &Request, providers: &[Provider]) -> Outcome {
    let mut out = Outcome {
        tokens: vec![], labels: vec![], head: request_link(request.seed, request.count),
        state: State { released: 0, provider: 0, phase: 0, referees: 0 }, strikes: vec![], own_steps: 0, placed: String::new(),
    };
    // Where to compute. This device holds no earlier reply and, in this stand-in, does not run whole replies itself.
    let exact = if providers.is_empty() { "none" } else { "ready" };
    let prompt = if request.private { "private" } else { "open" };
    out.placed = hub_compute(&format!("none none {exact} none {prompt}")).unwrap_or_default();
    if out.placed != "exact" {
        return out;
    }
    let able = if request.referee { "able" } else { "unable" };
    // The address the next record must name as its state before the step: the last released record's state after.
    let mut expected = state_address(request.seed);
    let mut unused: Vec<usize> = (0..providers.len()).rev().collect();
    let mut feeds: Vec<Feed> = vec![];
    // Two providers answer side by side when two are to be had: a difference between them is what calls the referee.
    for _ in 0..2 {
        if let Some(p) = unused.pop() {
            if let Some(f) = open(providers, p, request, 0, &out.head) { feeds.push(f); }
        }
    }
    while out.state.phase < 2 {
        let position = out.tokens.len() as u64;
        // Whether a provider other than `this` is still to be had.
        let others = |unused: &Vec<usize>, feeds: &Vec<Feed>, this: Option<usize>| {
            if unused.is_empty() && !feeds.iter().any(|f| Some(f.provider) != this) { "none" } else { "left" }
        };
        if feeds.is_empty() {
            // Nobody is answering: the last connection closed.
            let left = if unused.is_empty() { "none" } else { "left" };
            let event = format!("gone release {left} {able}");
            out.state = step(out.state, &event).expect("a step");
            if out.state.phase < 2 {
                let p = unused.pop().expect("a provider is left");
                if let Some(f) = open(providers, p, request, position, &out.head) { feeds.push(f); }
            }
            continue;
        }
        let mut heard: Vec<(usize, Signed)> = vec![];
        let mut ended = false;
        let mut gone: Vec<usize> = vec![];
        for (i, feed) in feeds.iter_mut().enumerate() {
            match hear(feed) {
                Heard::Link(s) => heard.push((feed.provider, s)),
                Heard::End => ended = true,
                Heard::Gone => gone.push(i),
            }
        }
        for i in gone.into_iter().rev() { feeds.remove(i); }
        if heard.is_empty() {
            if ended {
                out.state = step(out.state, &format!("end release {} {able}", others(&unused, &feeds, None))).expect("a step");
            }
            continue;
        }
        let differ = heard.len() == 2 && heard[0].1.record != heard[1].1.record;
        let mut own: Option<(u64, Hash)> = None;
        if differ {
            let left = if unused.is_empty() { "none" } else { "left" };
            let event = format!("differ release {left} {able}");
            let answer = hub_stream(&event).unwrap_or_default();
            out.state = step(out.state, &event).expect("a step");
            if answer == "referee" {
                // Fetch the state before this step by its address, check it, and run the one step here.
                let state = heard.iter().find_map(|(p, _)| fetch(providers, *p, &expected));
                if let Some(state) = state {
                    own = Some((engine_token(state), state_address(engine_state(state))));
                    out.own_steps += 1;
                }
            } else {
                // Nobody's word decides it. Neither reply is taken; another provider is asked when the word says resume.
                feeds.clear();
                if answer == "resume" {
                    let p = unused.pop().expect("a provider is left");
                    if let Some(f) = open(providers, p, request, position, &out.head) { feeds.push(f); }
                    continue;
                }
                break;
            }
        }
        let mut released = false;
        // Every record heard for this position is judged against the chain as it stood before any of them.
        let (head, before, last) = (out.head, expected, out.tokens.last().copied().unwrap_or(0));
        for (provider, signed) in heard {
            let r = signed.record.clone();
            let chain = if r.follows(&head, position, &before, last) { "linked" } else { "broken" };
            let valid = if signed.valid(&providers[provider].key) { "valid" } else { "none" };
            let mine = match own {
                None => "absent",
                Some((token, after)) if token == r.token_out && after == r.state_after => "equal",
                Some(_) => "differ",
            };
            let label = hub_reply(&format!("{chain} exact {valid} {mine}")).unwrap_or_default();
            let verdict = match label.as_str() {
                "recomputed" | "checkable" | "unchecked" => "release",
                "hold" => "hold",
                "strike" => "strike",
                _ => "refuse",
            };
            if verdict == "strike" {
                out.strikes.push(Strike { provider, evidence: signed.clone(), own_token: own.map(|o| o.0).unwrap_or_default() });
            }
            if verdict != "release" {
                feeds.retain(|f| f.provider != provider);
            }
            if verdict == "release" && released { continue; }
            let before = out.state.released;
            out.state = step(out.state, &format!("link {verdict} {} {able}", others(&unused, &feeds, Some(provider)))).expect("a step");
            if out.state.released > before {
                out.tokens.push(r.token_out);
                out.labels.push(label);
                out.head = r.link();
                expected = r.state_after;
                released = true;
            }
        }
        if !released && out.state.phase < 2 {
            // The position was not released. Feeds still open are one record ahead, so they are asked again from here.
            let again: Vec<usize> = feeds.drain(..).map(|f| f.provider).chain(unused.pop()).collect();
            for p in again {
                if let Some(f) = open(providers, p, request, position, &out.head) { feeds.push(f); }
            }
        }
    }
    out
}
