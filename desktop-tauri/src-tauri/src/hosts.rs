//! Whose address a request names, and what that address is answered with.
//!
//! Hologram's scheme answers at more than one host. `localhost` is the shell: its pages are Hologram's own and are
//! served the release. A name under `localhost` is an address of its own, so the webview keeps its storage and script
//! from every other's and from the shell's. Such an address is answered with the few files of the preview site and
//! nothing else of the release (shell/preview/route.mjs is the same rule for a browser), and only while the shell has
//! it open (`Open`): the shell says which names are open, this file holds the list and decides nothing. Any other
//! host is refused.
//!
//! A name is a κ and the kind of thing the κ names: `<κ>--<kind>`, or `<κ>--<kind>--<part>` (a port, or `check`, as
//! the preview host writes it). Two kinds of κ are never equated, so a name with no kind is refused. The one kind
//! today is `space`: a project's space, the same across its edits, so a preview's storage lasts as long as the project.
//! The κ is in the shell's own form for a host name (shell/origin.mjs): the 32 bytes of the BLAKE3 label in lowercase
//! base32, unpadded, 52 characters, which fits a DNS label where the 64 hex digits do not.
//!
//! As a page writes it, such an address is `hologram://<name>.localhost/` on macOS and Linux and
//! `http://hologram.<name>.localhost/` on Windows and Android, where the webview reaches the scheme through
//! `http://hologram.` (wry's custom-protocol form); the handler sees the host `<name>.localhost` on each.
//!
//! This file uses the standard library only, so its tests run without building the app.

use std::collections::BTreeSet;
use std::sync::Mutex;

/// Whose address a host is.
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Host<'a> {
    /// The shell's own address.
    Shell,
    /// An address of its own: the name's κ and kind (`<κ>--<kind>`), without any part after them.
    Name(&'a str),
    /// No address Hologram answers at.
    Refused,
}

const KAPPA_LEN: usize = 52;
/// The kinds of κ a name may carry.
const KINDS: [&str; 1] = ["space"];
/// The most names open at once.
const MOST_OPEN: usize = 64;

/// True when `text` is 32 bytes in lowercase unpadded base32: 52 characters, the four bits left over zero.
fn is_kappa(text: &str) -> bool {
    let b = text.as_bytes();
    b.len() == KAPPA_LEN && b.iter().all(|c| matches!(c, b'a'..=b'z' | b'2'..=b'7')) && matches!(b[KAPPA_LEN - 1], b'a' | b'q')
}

/// True for the part after the kind: a port or a short word, lowercase letters and digits only.
fn is_part(text: &str) -> bool {
    (1..=10).contains(&text.len()) && text.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

/// The κ and kind of a name (`<κ>--<kind>` or `<κ>--<kind>--<part>`), or None when it is not one.
pub fn base_of(name: &str) -> Option<&str> {
    let mut parts = name.split("--");
    let (kappa, kind, part) = (parts.next()?, parts.next()?, parts.next());
    if parts.next().is_some() || !is_kappa(kappa) || !KINDS.contains(&kind) || !part.map_or(true, is_part) {
        return None;
    }
    Some(&name[..kappa.len() + 2 + kind.len()])
}

/// Whose address `host` is, as the scheme's handler sees it (`localhost`, or `<name>.localhost`).
pub fn of(host: Option<&str>) -> Host<'_> {
    match host {
        Some("localhost") => Host::Shell,
        Some(host) => host.strip_suffix(".localhost").and_then(base_of).map_or(Host::Refused, Host::Name),
        None => Host::Refused,
    }
}

/// The names now open. Only the shell adds to it or takes from it; a name not in it is refused like any unknown host.
#[derive(Default)]
pub struct Open(Mutex<BTreeSet<String>>);

// On a phone no page can open a name yet, so two of these are unused there.
#[allow(dead_code)]
impl Open {
    /// Opens `name` (a κ and its kind, no part). False when it is not such a name, or too many are open.
    pub fn open(&self, name: &str) -> bool {
        let mut names = self.0.lock().unwrap();
        if base_of(name) != Some(name) || (names.len() >= MOST_OPEN && !names.contains(name)) {
            return false;
        }
        names.insert(name.to_string());
        true
    }

    /// Closes `name`. True when it was open.
    pub fn close(&self, name: &str) -> bool {
        self.0.lock().unwrap().remove(name)
    }

    pub fn has(&self, name: &str) -> bool {
        self.0.lock().unwrap().contains(name)
    }
}

/// What a name's address answers a path with.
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

/// The headers every answer at a name's address carries, as shell/preview/route.mjs gives them.
pub const HEADERS: [(&str, &str); 5] = [
    ("access-control-allow-origin", "*"),
    ("cross-origin-resource-policy", "cross-origin"),
    ("cross-origin-embedder-policy", "require-corp"),
    ("x-content-type-options", "nosniff"),
    ("referrer-policy", "no-referrer"),
];

/// The answer for `path` at a name's address: one of the site's files, or its page. Nothing else is ever served.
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
    fn a_name_is_a_kappa_and_its_kind() {
        assert_eq!(K.len(), 52);
        let base = format!("{K}--space");
        assert_eq!(of(Some(&format!("{base}.localhost"))), Host::Name(&base));
        assert_eq!(of(Some(&format!("{base}--3000.localhost"))), Host::Name(&base));
        assert_eq!(of(Some(&format!("{base}--check.localhost"))), Host::Name(&base));
    }

    #[test]
    fn a_name_with_no_kind_or_an_unknown_one_is_refused() {
        for host in [
            format!("{K}.localhost"),
            format!("{K}--3000.localhost"),
            format!("{K}--check.localhost"),
            format!("{K}--app.localhost"),
            format!("{K}--spaces.localhost"),
            format!("{K}--SPACE.localhost"),
            format!("{K}--space--.localhost"),
            format!("{K}--space--a-b.localhost"),
            format!("{K}--space--3000--1.localhost"),
            format!("{K}--space--12345678901.localhost"),
            format!("{K}-space.localhost"),
            "app.localhost".to_string(),
            "space.localhost".to_string(),
            "evil.com".to_string(),
            "localhost.evil.com".to_string(),
            format!("{K}--space.evil.com"),
            format!("{K}--space.localhost.evil.com"),
            format!("x.{K}--space.localhost"),
            format!("{}--space.localhost", &K[1..]),
            format!("{K}a--space.localhost"),
            format!("{}b--space.localhost", &K[..51]),
            format!("{}--space.localhost", K.to_uppercase()),
            format!("{}1--space.localhost", &K[..51]),
        ] {
            assert_eq!(of(Some(&host)), Host::Refused, "{host}");
        }
    }

    #[test]
    fn only_a_name_the_shell_opened_is_open() {
        let open = Open::default();
        let base = format!("{K}--space");
        assert!(!open.has(&base));
        assert!(!open.open(K), "no kind");
        assert!(!open.open(&format!("{base}--3000")), "a part is not a name to open");
        assert!(!open.open("localhost"));
        assert!(open.open(&base));
        assert!(open.open(&base), "again");
        assert!(open.has(&base));
        assert!(open.close(&base));
        assert!(!open.close(&base));
        assert!(!open.has(&base));
    }

    #[test]
    fn no_more_than_the_most_are_open() {
        let open = Open::default();
        let letters = "abcdefghijklmnopqrstuvwxyz234567";
        let name = |i: usize| format!("{}{}{}q--space", &K[..49], &letters[i / 32..i / 32 + 1], &letters[i % 32..i % 32 + 1]);
        for i in 0..MOST_OPEN {
            assert!(open.open(&name(i)), "{i}");
        }
        assert!(!open.open(&name(MOST_OPEN)));
        assert!(open.open(&name(0)), "one already open");
        assert!(open.close(&name(0)));
        assert!(open.open(&name(MOST_OPEN)));
    }

    #[test]
    fn a_names_address_serves_the_site_and_nothing_else() {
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
