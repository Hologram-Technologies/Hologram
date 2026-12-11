//! The router loop. It gathers facts (what each feed sent, signatures, its own run of a step), hands them to
//! the exported models, and does what they answer: the Round model names the event and the effect, the Judge
//! model labels each record, and the Router model's functions move the state.

use crate::provider::{engine_state, engine_token, Provider};
use crate::wire::{hex, judge, name, request_link, state_address, state_of, unhex, Hash, Signed, VERDICTS};
use crate::{apply, hub_compute, State};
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
    state_of(&block)
}

fn hear(feed: &mut Feed) -> Heard {
    match feed.lines.next() {
        Some(Ok(line)) if line.trim() == "END" => Heard::End,
        Some(Ok(line)) => Signed::parse(&line).map(Heard::Link).unwrap_or(Heard::Gone),
        _ => Heard::Gone,
    }
}

pub fn run(request: &Request, providers: &[Provider]) -> Outcome { run_with(request, providers, &mut |_, _| {}) }

/// As `run`, telling `released` each token and its label the moment the models release it.
pub fn run_with(request: &Request, providers: &[Provider], on_release: &mut dyn FnMut(u64, &str)) -> Outcome {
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
    let able: u8 = if request.referee { 0 } else { 1 };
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
        // Hear one message from every open feed.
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
        let same = heard.len() == 2 && heard[0].1.record == heard[1].1.record;
        // The Round model names the event these facts amount to, the stream word's answer to it, and what to do.
        let facts = [heard.len() as u8, same as u8, ended as u8, feeds.len() as u8, unused.len() as u8, able];
        let [event, answer, effect] = round(uor_round_plan::run(uor_round_plan::Bytes::lit(&facts)).ok().map(|b| b.octets().to_vec()));
        let mut own: Option<(u64, Hash)> = None;
        if event != NOTHING {
            out.state = apply(out.state, answer);
            match effect {
                ASK_NEXT | CLOSE_ALL_ASK_NEXT => {
                    if effect == CLOSE_ALL_ASK_NEXT { feeds.clear(); }
                    // A feed kept open has already sent this position, so it is asked again from here beside the new one.
                    let ask: Vec<usize> = feeds.drain(..).map(|f| f.provider).chain(unused.pop()).collect();
                    for p in ask {
                        if let Some(f) = open(providers, p, request, position, &out.head) { feeds.push(f); }
                    }
                    continue;
                }
                RUN_STEP_HERE => {
                    // Fetch the state before this step by its address, check it, and run the one step here.
                    if let Some(state) = heard.iter().find_map(|(p, _)| fetch(providers, *p, &expected)) {
                        own = Some((engine_token(state), state_address(engine_state(state))));
                        out.own_steps += 1;
                    }
                }
                _ => continue,
            }
        } else if heard.is_empty() {
            continue;
        }
        let mut released = false;
        // Every record heard for this position is judged against the chain as it stood before any of them.
        let (head, before, last) = (out.head, expected, out.tokens.last().copied().unwrap_or(0));
        for (provider, signed) in heard {
            let r = signed.record.clone();
            // The Judge model checks the record against the chain and this device's own run, and gives its label and verdict.
            let (label, verdict) = judge(&r, signed.valid(&providers[provider].key), &head, position, &before, last, own).unwrap_or(("refuse", "refuse"));
            if verdict == "release" && released { continue; }
            if verdict == "strike" {
                out.strikes.push(Strike { provider, evidence: signed.clone(), own_token: own.map(|o| o.0).unwrap_or_default() });
            }
            let code = VERDICTS.iter().position(|v| *v == verdict).unwrap_or(2) as u8;
            let other_feeds = feeds.iter().filter(|f| f.provider != provider).count() as u8;
            let facts = [code, other_feeds, unused.len() as u8, able];
            let [_, answer, effect] = round(uor_round_link::run(uor_round_link::Bytes::lit(&facts)).ok().map(|b| b.octets().to_vec()));
            out.state = apply(out.state, answer);
            match effect {
                RELEASE => {
                    out.tokens.push(r.token_out);
                    out.labels.push(label.to_string());
                    on_release(r.token_out, label);
                    out.head = r.link();
                    expected = r.state_after;
                    released = true;
                }
                DROP_PROVIDER => feeds.retain(|f| f.provider != provider),
                _ => {}
            }
        }
        let again = uor_round_close::run(uor_round_close::Bytes::lit(&[released as u8, out.state.phase as u8])).ok().map(|b| b.octets().to_vec());
        if again == Some(vec![1]) {
            // The position was not released. Feeds still open are one record ahead, so they are asked again from here.
            let ask: Vec<usize> = feeds.drain(..).map(|f| f.provider).chain(unused.pop()).collect();
            for p in ask {
                if let Some(f) = open(providers, p, request, position, &out.head) { feeds.push(f); }
            }
        }
    }
    out
}

// What the Round model can tell the loop to do.
const NOTHING: u8 = 0xff;
const ASK_NEXT: u8 = 1;
const CLOSE_ALL_ASK_NEXT: u8 = 2;
const RUN_STEP_HERE: u8 = 3;
const RELEASE: u8 = 4;
const DROP_PROVIDER: u8 = 5;

/// The model's three bytes: event, answer, effect. Anything else stops the reply.
fn round(bytes: Option<Vec<u8>>) -> [u8; 3] {
    match bytes.as_deref() { Some([e, a, f]) => [*e, *a, *f], _ => [0, 5, 6] }
}
