//! Runs the loopback endpoint as a program: `endpoint [port]` (default 8787), over two stand-in providers and the table of local programs.
use inference_router_host::provider::{spawn, Conduct};
use inference_router_host::serve::{serve_on, Setup};

fn main() {
    let port = std::env::args().nth(1).and_then(|p| p.parse().ok()).unwrap_or(8787);
    let address = serve_on(port, Setup { providers: vec![spawn(1, Conduct::Honest), spawn(2, Conduct::Honest)], added: vec![], table: true });
    println!("listening on http://{address}/api/v1 (also /v1)");
    loop { std::thread::park(); }
}
