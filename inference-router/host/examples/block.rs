//! Prints a token record's block in hex, for the rules app's acceptance vectors.
use inference_router_host::wire::{Record, hex};
fn main() {
    let r = Record { prev: [1; 32], model: [2; 32], position: 7, token_in: 576, token_out: 6722, state_before: [0; 32], state_after: [0; 32] };
    let mut wrong = r.clone(); wrong.token_out = 9;
    println!("{}\n{}\n{}", hex(&r.block()), hex(&r.link()), hex(&wrong.block()));
}
