//! A stand-in provider on 127.0.0.1, for tests. It runs the exported stand-in step and signs each record.
//! Request, one line: `GEN <seed> <count> <from position> <previous link, hex>`. Reply: one signed record a line, then `END`.
//! `GET <state address, hex>` answers with the state's block, which the asker checks against the address.

use crate::wire::{hex, model_link, state_address, state_block, unhex, Record, Signed, RULE};
use ed25519_dalek::{SigningKey, VerifyingKey};
use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

#[derive(Clone, Copy, Debug)]
pub enum Conduct {
    Honest,
    /// Signs a wrong token from this position on.
    LiesFrom(u64),
    /// Closes the connection before sending this position.
    DropsAt(u64),
    /// Sends records without a usable signature.
    Unsigned,
}

pub struct Provider { pub address: SocketAddr, pub key: VerifyingKey, pub connections: Arc<AtomicUsize> }

pub fn engine_state(state: u64) -> u64 { crate::stand_in_state(state) }
pub fn engine_token(state: u64) -> u64 { crate::stand_in_token(state) }

/// The engine state before `position`, from the seed.
pub fn state_at(seed: u64, position: u64) -> u64 { (0..position).fold(seed, |s, _| engine_state(s)) }

pub fn spawn(name: u8, conduct: Conduct) -> Provider {
    let signing = SigningKey::from_bytes(&[name; 32]);
    let key = signing.verifying_key();
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
    let address = listener.local_addr().expect("address");
    let connections = Arc::new(AtomicUsize::new(0));
    let seen = connections.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            seen.fetch_add(1, Ordering::SeqCst);
            let mut line = String::new();
            if BufReader::new(&stream).read_line(&mut line).is_err() { continue; }
            let f: Vec<&str> = line.split_whitespace().collect();
            if f.len() == 2 && f[0] == "GET" {
                // The stand-in engine has 251 states; a real provider looks the state up by its address.
                if let Some(s) = (0..251u64).find(|s| hex(&state_address(*s)) == f[1]) { let _ = writeln!(stream, "{}", hex(&state_block(s))); }
                continue;
            }
            if f.len() != 5 || f[0] != "GEN" { continue; }
            let (Ok(seed), Ok(count), Ok(from)) = (f[1].parse::<u64>(), f[2].parse::<u64>(), f[3].parse::<u64>()) else { continue };
            let Some(Ok(mut prev)) = unhex(f[4]).map(<[u8; 32]>::try_from) else { continue };
            let mut state = state_at(seed, from);
            let mut token_in = if from == 0 { 0 } else { engine_token(state_at(seed, from - 1)) };
            let mut done = true;
            for position in from..count {
                if matches!(conduct, Conduct::DropsAt(at) if position >= at) { done = false; break; }
                let mut token = engine_token(state);
                if matches!(conduct, Conduct::LiesFrom(at) if position >= at) { token = (token + 1) % 251; }
                let record = Record {
                    prev, model: model_link(), position, token_in, token_out: token, rule: RULE.into(),
                    state_before: state_address(state), state_after: state_address(engine_state(state)),
                };
                prev = record.link();
                token_in = engine_token(state);
                let mut signed = Signed::sign(record, &signing);
                if matches!(conduct, Conduct::Unsigned) { signed.signature = vec![0; 64]; }
                if writeln!(stream, "{}", signed.line()).is_err() { done = false; break; }
                state = engine_state(state);
            }
            if done { let _ = writeln!(stream, "END"); }
        }
    });
    Provider { address, key, connections }
}
