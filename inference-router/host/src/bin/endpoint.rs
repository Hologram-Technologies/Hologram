//! Runs the loopback endpoint as a program: `endpoint [port] [test provider port]` (default 8787), over two stand-in
//! providers and the table of local programs. With a second port, a test provider is started there for the hub page;
//! with a third, a page on another origin standing in for a holohub.io model page.
use inference_router_host::provider::{spawn, Conduct};
use inference_router_host::serve::{serve_on, Setup};

fn main() {
    let port = std::env::args().nth(1).and_then(|p| p.parse().ok()).unwrap_or(8787);
    let address = serve_on(port, Setup { providers: vec![spawn(1, Conduct::Honest), spawn(2, Conduct::Honest)], added: vec![], table: true });
    if let Some(p) = std::env::args().nth(2).and_then(|p| p.parse().ok()) { inference_router_host::hub::test_gateway(p); println!("test provider on 127.0.0.1:{p}"); }
    if let Some(p) = std::env::args().nth(3).and_then(|p| p.parse().ok()) { inference_router_host::hub::test_site(p, address.port()); println!("stand-in site on http://localhost:{p}"); }
    println!("listening on http://{address}/api/v1 (also /v1)");
    loop { std::thread::park(); }
}
