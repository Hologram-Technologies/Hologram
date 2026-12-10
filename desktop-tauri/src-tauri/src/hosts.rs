//! Whose address a request names, and what that address is answered with.
//!
//! Hologram's scheme answers at more than one host. `localhost` is the shell: its pages are Hologram's own and are
//! served the release. Every app has an address of its own, its κ as a host name under `localhost`, so the webview
//! keeps one app's storage and script from another's and from the shell's. An app's address is answered with the few
//! files of the preview site and nothing else of the release (shell/preview/route.mjs is the same rule for a browser).
//! Any other host is refused.
//!
//! The κ in a host name is the shell's own form (shell/origin.mjs): the 32 bytes of the BLAKE3 label in lowercase
//! base32, unpadded, 52 characters, which fits a DNS label where the 64 hex digits do not. A part may follow it after
//! `--` (a port of the app, or `check`), as the preview host writes it.
//!
//! As a page writes it, an app's address is `hologram://<κ>.localhost/` on macOS and Linux and
//! `http://hologram.<κ>.localhost/` on Windows and Android, where the webview reaches the scheme through
//! `http://hologram.` (wry's custom-protocol form); the handler sees the host `<κ>.localhost` on each.
//!
//! This file uses the standard library only, so its tests run without building the app.

/// Whose address a host is.
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Host {
    /// The shell's own address.
    Shell,
    /// An app's own address, named by its κ.
    App,
    /// No address Hologram answers at.
    Refused,
}

const KAPPA_LEN: usize = 52;

/// True when `text` is 32 bytes in lowercase unpadded base32: 52 characters, the four bits left over zero.
fn is_kappa(text: &str) -> bool {
    let b = text.as_bytes();
    b.len() == KAPPA_LEN && b.iter().all(|c| matches!(c, b'a'..=b'z' | b'2'..=b'7')) && matches!(b[KAPPA_LEN - 1], b'a' | b'q')
}

/// True for the part after `--`: a port or a short word, lowercase letters and digits only.
fn is_part(text: &str) -> bool {
    (1..=10).contains(&text.len()) && text.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

/// Whose address `host` is, as the scheme's handler sees it (`localhost`, or `<κ>.localhost`, or `<κ>--<part>.localhost`).
pub fn of(host: Option<&str>) -> Host {
    let Some(host) = host else { return Host::Refused };
    if host == "localhost" {
        return Host::Shell;
    }
    let Some(name) = host.strip_suffix(".localhost") else { return Host::Refused };
    let (kappa, part) = match name.split_once("--") {
        Some((kappa, part)) => (kappa, Some(part)),
        None => (name, None),
    };
    if is_kappa(kappa) && part.map_or(true, is_part) {
        Host::App
    } else {
        Host::Refused
    }
}

/// What an app's address answers a path with.
#[derive(Debug, PartialEq, Eq)]
pub struct Answer {
    /// The release path of the file served.
    pub file: &'static str,
    /// False when the path named no file of the site: the fallback page is served, with 404.
    pub found: bool,
    pub content_type: &'static str,
    pub cache: &'static str,
}

const PAGE: (&str, &str, &str) = ("preview/site/index.html", "text/html; charset=utf-8", "public, max-age=600");
const FILES: [(&str, (&str, &str, &str)); 4] = [
    ("/__holospace-sw.js", ("preview/site/__holospace-sw.js", "text/javascript; charset=utf-8", "no-cache")),
    ("/__holospace/relay.html", ("preview/site/__holospace/relay.html", "text/html; charset=utf-8", "public, max-age=600")),
    ("/__holospace/relay.mjs", ("preview/site/__holospace/relay.mjs", "text/javascript; charset=utf-8", "public, max-age=600")),
    ("/__holospace/preview.mjs", ("preview/site/__holospace/preview.mjs", "text/javascript; charset=utf-8", "public, max-age=600")),
];

/// The headers every answer at an app's address carries, as shell/preview/route.mjs gives them.
pub const HEADERS: [(&str, &str); 5] = [
    ("access-control-allow-origin", "*"),
    ("cross-origin-resource-policy", "cross-origin"),
    ("cross-origin-embedder-policy", "require-corp"),
    ("x-content-type-options", "nosniff"),
    ("referrer-policy", "no-referrer"),
];

/// The answer for `path` at an app's address: one of the site's files, or its page. Nothing else is ever served.
pub fn route(path: &str) -> Answer {
    let named = FILES.iter().find(|(at, _)| *at == path).map(|(_, f)| *f);
    let (file, content_type, cache) = named.unwrap_or(PAGE);
    Answer { file, found: named.is_some() || path == "/" || path == "/index.html", content_type, cache }
}

#[cfg(test)]
mod tests {
    use super::*;

    const K: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaq";

    #[test]
    fn the_shell_is_localhost_alone() {
        assert_eq!(of(Some("localhost")), Host::Shell);
        assert_eq!(of(Some("LOCALHOST")), Host::Refused);
        assert_eq!(of(Some("")), Host::Refused);
        assert_eq!(of(None), Host::Refused);
    }

    #[test]
    fn an_app_is_its_kappa_under_localhost() {
        assert_eq!(K.len(), 52);
        assert_eq!(of(Some(&format!("{K}.localhost"))), Host::App);
        assert_eq!(of(Some(&format!("{K}--3000.localhost"))), Host::App);
        assert_eq!(of(Some(&format!("{K}--check.localhost"))), Host::App);
    }

    #[test]
    fn a_name_that_is_not_a_kappa_is_refused() {
        for host in [
            "app.localhost".to_string(),
            "evil.com".to_string(),
            "localhost.evil.com".to_string(),
            format!("{K}.evil.com"),
            format!("{K}.localhost.evil.com"),
            format!("x.{K}.localhost"),
            format!("{}.localhost", &K[1..]),
            format!("{K}a.localhost"),
            format!("{}b.localhost", &K[..51]),
            format!("{}.localhost", K.to_uppercase()),
            format!("{}1.localhost", &K[..51]),
            format!("{K}--.localhost"),
            format!("{K}--a-b.localhost"),
            format!("{K}--3000--1.localhost"),
            format!("{K}--12345678901.localhost"),
        ] {
            assert_eq!(of(Some(&host)), Host::Refused, "{host}");
        }
    }

    #[test]
    fn an_apps_address_serves_the_site_and_nothing_else() {
        assert_eq!(route("/"), Answer { file: "preview/site/index.html", found: true, content_type: PAGE.1, cache: PAGE.2 });
        assert!(route("/index.html").found);
        assert_eq!(route("/__holospace-sw.js").file, "preview/site/__holospace-sw.js");
        assert_eq!(route("/__holospace-sw.js").cache, "no-cache");
        assert_eq!(route("/__holospace/relay.html").file, "preview/site/__holospace/relay.html");
        for path in ["/agents.html", "/release.json", "/kernels/kernel.json", "/__holospace/../agents.html", "/__holospace/relay.html/", "//", "/index.html?x"] {
            let answer = route(path);
            assert_eq!(answer.file, "preview/site/index.html", "{path}");
            assert!(!answer.found, "{path}");
        }
    }
}
