//! The guest's only way out: an HTTP proxy on the host's vsock port 3128, deciding each connection by the proved
//! egress word (`policy::egress`). The guest has no network device at all; the agent offers this proxy on the
//! guest's 127.0.0.1:3128 and sets `http_proxy`/`https_proxy` for every command. Deny by default: a host must be
//! named, every address it resolves to is judged (private ranges refused whatever the name), ports 80 and 443 only.

use crate::policy;
use crate::{GuestPort, GuestSender};
use std::io::{Read, Write};
use std::net::{Shutdown, TcpStream, ToSocketAddrs};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const MAX_HEAD: usize = 16 * 1024;

/// The hosts a person named: exact names, or `*.example.com` for its subdomains.
#[derive(Clone, Default, Debug)]
pub struct Named(pub Vec<String>);

impl Named {
    pub fn has(&self, host: &str) -> bool {
        let h = host.trim_end_matches('.').to_ascii_lowercase();
        self.0.iter().any(|n| {
            let n = n.to_ascii_lowercase();
            match n.strip_prefix("*.") {
                Some(suffix) => h.ends_with(&format!(".{suffix}")),
                None => h == n,
            }
        })
    }
}

/// Where a request asks to go: (host, port, whether it is a CONNECT tunnel).
fn target(head: &str) -> Option<(String, u16, bool)> {
    let line = head.lines().next()?;
    let mut parts = line.split_whitespace();
    let method = parts.next()?;
    let uri = parts.next()?;
    let (authority, default_port, tunnel) = if method.eq_ignore_ascii_case("CONNECT") {
        (uri.to_string(), 443, true)
    } else {
        let rest = uri.strip_prefix("http://")?;
        (rest.split('/').next()?.to_string(), 80, false)
    };
    let authority = authority.rsplit('@').next()?.to_string();
    let (host, port) = if let Some(v6) = authority.strip_prefix('[') {
        let (h, p) = v6.split_once(']')?;
        (h.to_string(), p.strip_prefix(':').map(|p| p.parse().ok()).unwrap_or(Some(default_port))?)
    } else {
        match authority.rsplit_once(':') {
            Some((h, p)) => (h.to_string(), p.parse().ok()?),
            None => (authority.clone(), default_port),
        }
    };
    if host.is_empty() {
        return None;
    }
    Some((host, port, tunnel))
}

/// Decides and connects, or says why not (a refusal's code).
pub fn open(named: &Named, host: &str, port: u16) -> Result<TcpStream, String> {
    let is_named = named.has(host);
    if !is_named {
        // Refused before any name is looked up: the guest learns nothing of the host's resolver.
        return Err(policy::EgressRefusal::NotNamed.code().to_string());
    }
    let addrs: Vec<_> = (host, port).to_socket_addrs().map_err(|_| "egress.resolve".to_string())?.collect();
    let mut last = "egress.resolve".to_string();
    for a in addrs {
        match policy::egress(is_named, a.ip(), a.port()) {
            Ok(()) => match TcpStream::connect_timeout(&a, Duration::from_secs(10)) {
                Ok(s) => return Ok(s),
                Err(_) => last = "egress.connect".to_string(),
            },
            Err(r) => last = r.code().to_string(),
        }
    }
    Err(last)
}

#[derive(Default)]
struct State {
    head: Vec<u8>,
    upstream: Option<TcpStream>,
    early: Vec<u8>,
    started: bool,
    closed: bool,
}

pub struct ProxyPort {
    state: Arc<Mutex<State>>,
    sender: Arc<dyn GuestSender>,
    named: Named,
}

pub fn port(named: Named, sender: Box<dyn GuestSender>) -> Box<dyn GuestPort> {
    Box::new(ProxyPort { state: Arc::default(), sender: Arc::from(sender), named })
}

fn refuse(sender: &Arc<dyn GuestSender>, code: &str) {
    let body = format!("refused by Hologram's egress rule: {code}\n");
    let reply = format!(
        "HTTP/1.1 403 Forbidden\r\nX-Hologram-Refusal: {code}\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = sender.send(reply.as_bytes());
    sender.close();
}

impl GuestPort for ProxyPort {
    fn data(&mut self, data: &[u8]) {
        let Ok(mut s) = self.state.lock() else { return };
        if s.closed {
            return;
        }
        if let Some(up) = s.upstream.as_mut() {
            if up.write_all(data).is_err() {
                s.closed = true;
                self.sender.close();
            }
            return;
        }
        if s.started {
            s.early.extend_from_slice(data);
            return;
        }
        s.head.extend_from_slice(data);
        let Some(end) = s.head.windows(4).position(|w| w == b"\r\n\r\n") else {
            if s.head.len() > MAX_HEAD {
                s.closed = true;
                let sender = self.sender.clone();
                std::thread::spawn(move || refuse(&sender, "egress.request"));
            }
            return;
        };
        s.started = true;
        let head = s.head[..end + 4].to_vec();
        let rest = s.head[end + 4..].to_vec();
        s.early = rest;
        let state = self.state.clone();
        let sender = self.sender.clone();
        let named = self.named.clone();
        // Resolving and connecting take time; not on the vCPU's thread.
        std::thread::spawn(move || {
            let text = String::from_utf8_lossy(&head).to_string();
            let Some((host, port, tunnel)) = target(&text) else {
                return refuse(&sender, "egress.request");
            };
            let mut up = match open(&named, &host, port) {
                Ok(s) => s,
                Err(code) => return refuse(&sender, &code),
            };
            let Ok(mut reader) = up.try_clone() else { return refuse(&sender, "egress.connect") };
            if tunnel {
                if sender.send(b"HTTP/1.1 200 Connection established\r\n\r\n").is_err() {
                    return;
                }
            } else if up.write_all(&head).is_err() {
                return refuse(&sender, "egress.connect");
            }
            {
                let Ok(mut s) = state.lock() else { return };
                let early = std::mem::take(&mut s.early);
                if !early.is_empty() && up.write_all(&early).is_err() {
                    return refuse(&sender, "egress.connect");
                }
                s.upstream = Some(up);
            }
            let mut buf = vec![0u8; 64 * 1024];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        if sender.send(&buf[..n]).is_err() {
                            break;
                        }
                    }
                }
            }
            let _ = reader.shutdown(Shutdown::Both);
            sender.close();
        });
    }

    fn closed(&mut self) {
        if let Ok(mut s) = self.state.lock() {
            s.closed = true;
            if let Some(up) = s.upstream.take() {
                let _ = up.shutdown(Shutdown::Both);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn targets() {
        assert_eq!(target("CONNECT example.com:443 HTTP/1.1\r\n"), Some(("example.com".into(), 443, true)));
        assert_eq!(target("GET http://deb.debian.org/debian/ HTTP/1.1\r\n"), Some(("deb.debian.org".into(), 80, false)));
        assert_eq!(target("GET http://[2001:db8::1]:8080/ HTTP/1.1\r\n"), Some(("2001:db8::1".into(), 8080, false)));
        assert_eq!(target("GET /local HTTP/1.1\r\n"), None);
    }

    #[test]
    fn names() {
        let n = Named(vec!["deb.debian.org".into(), "*.github.com".into()]);
        assert!(n.has("deb.debian.org"));
        assert!(n.has("DEB.debian.org."));
        assert!(n.has("api.github.com"));
        assert!(!n.has("github.com.evil.net"));
        assert!(!n.has("evil.net"));
        assert_eq!(open(&n, "evil.net", 443).err().as_deref(), Some("egress.not-named"));
    }
}
