//! Whose address a request names, and what that address is answered with.
//!
//! Hologram's scheme answers at more than one host. `localhost` is the shell: its pages are Hologram's own and are
//! served the release. A name under `localhost` is an address of its own, so the webview keeps its storage and script
//! from every other's and from the shell's. Such an address is answered with the few files of the preview site and
//! nothing else of the release (shell/preview/route.mjs is the same rule for a browser), and only while the shell has
//! it open (`Open`): the shell says which names are open, this file holds the list and decides nothing. Any other
//! host is refused.
//!
//! A host is a κ and the kind of thing the κ names, each in a label of its own: `<kind>.<κ>.localhost`, or
//! `<kind>--<part>.<κ>.localhost` (a port, or `check`, as the preview host writes it). It is read from the right: the
//! label before `localhost` is the κ, the one before that the kind, never the other way. Two kinds of κ are never
//! equated, so a host with no kind is refused. There are two kinds. `space` is a project's space, the same across its
//! edits, so a preview's storage lasts as long as the project; any space κ may be opened. `page` is one of Hologram's
//! own pages that shows text written by others (the Messenger, the GitHub catalog), kept apart from the shell. A
//! page's κ names it by its fixed name, BLAKE3 of `hologram/page/<name>`, not by its content, so its storage lasts
//! across updates of Hologram. The pages are a short list fixed here (`PAGES`): any other page κ is refused, whoever
//! asks. Until a page's own files are served (they are not yet), its address answers nothing. The κ is in the shell's own form for a host name
//! (shell/origin.mjs, `<κ>.<domain>`): the 32 bytes of the BLAKE3 label in lowercase base32, unpadded, 52 characters.
//! Every label is 63 characters or fewer and the whole host 253 or fewer, as a host name must be: a longer label is
//! never reached by the webview, so none is answered. The name the shell opens is the kind and the κ with no part,
//! `<kind>.<κ>`, and every part of it is answered while it is open.
//!
//! As a page writes it, such an address is `hologram://<host>/` on macOS and Linux and `http://hologram.<host>/`
//! on Windows and Android, where the webview reaches the scheme through `http://hologram.` (wry's custom-protocol
//! form); the handler sees `<host>` on each.
//!
//! This file uses the standard library only, so its tests run without building the app.

use std::collections::BTreeSet;
use std::sync::Mutex;

/// Whose address a host is.
#[derive(Debug, PartialEq, Eq, Clone)]
pub enum Host {
    /// The shell's own address.
    Shell,
    /// An address of its own: the name it is under (`<kind>.<κ>`), without any part.
    Name(String),
    /// No address Hologram answers at.
    Refused,
}

const KAPPA_LEN: usize = 52;
/// The longest label and the longest host a host name may have.
const LABEL_MOST: usize = 63;
const HOST_MOST: usize = 253;
/// The kinds of κ a name may carry.
const KINDS: [&str; 2] = ["space", "page"];
/// Hologram's own pages, each named by BLAKE3 of `hologram/page/<name>` in the same base32: the only page κs there are.
pub const PAGES: [(&str, &str); 2] = [
    ("messenger", "awwzs4yavajfu5gwrosr6jtwljcqrt42iicvkwixqqjt5wcy5mca"),
    ("catalog", "yqdizdsawvojg7zqrywubdwrbt6j4ig7xqd7ipufaqtem73ndnrq"),
];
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

/// The name a host is under (`<kind>.<κ>`), from `<kind>.<κ>` or `<kind>--<part>.<κ>`, or None when it is not one.
/// Read from the right: the κ first, then the kind.
pub fn name_of(host: &str) -> Option<String> {
    if host.len() + ".localhost".len() > HOST_MOST || host.split('.').any(|label| label.is_empty() || label.len() > LABEL_MOST) {
        return None;
    }
    let (rest, kappa) = host.rsplit_once('.')?;
    if !is_kappa(kappa) || rest.contains('.') {
        return None;
    }
    let mut words = rest.split("--");
    let (kind, part) = (words.next()?, words.next());
    if words.next().is_some() || !KINDS.contains(&kind) || !part.map_or(true, is_part) {
        return None;
    }
    if kind == "page" && !PAGES.iter().any(|(_, k)| *k == kappa) {
        return None;
    }
    Some(format!("{kind}.{kappa}"))
}

/// Whose address `host` is, as the scheme's handler sees it (`localhost`, or `<host>.localhost`).
pub fn of(host: Option<&str>) -> Host {
    match host {
        Some("localhost") => Host::Shell,
        Some(host) => host.strip_suffix(".localhost").and_then(name_of).map_or(Host::Refused, Host::Name),
        None => Host::Refused,
    }
}

/// The names now open. Only the shell adds to it or takes from it; a name not in it is refused like any unknown host.
#[derive(Default)]
pub struct Open(Mutex<BTreeSet<String>>);

// On a phone no page can open a name yet, so two of these are unused there.
#[allow(dead_code)]
impl Open {
    /// Opens `name` (a kind and its κ, `<kind>.<κ>`, no part). False when it is not such a name, or too many are open.
    pub fn open(&self, name: &str) -> bool {
        let mut names = self.0.lock().unwrap();
        if name_of(name).as_deref() != Some(name) || (names.len() >= MOST_OPEN && !names.contains(name)) {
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
    fn a_host_is_a_kind_and_a_kappa_each_in_its_own_label() {
        assert_eq!(K.len(), 52);
        let name = format!("space.{K}");
        assert_eq!(of(Some(&format!("space.{K}.localhost"))), Host::Name(name.clone()));
        assert_eq!(of(Some(&format!("space--3000.{K}.localhost"))), Host::Name(name.clone()));
        assert_eq!(of(Some(&format!("space--8080.{K}.localhost"))), Host::Name(name.clone()));
        assert_eq!(of(Some(&format!("space--check.{K}.localhost"))), Host::Name(name));
    }

    #[test]
    fn a_page_is_one_of_hologram_s_own_and_no_other() {
        for (_, k) in PAGES {
            assert!(is_kappa(k), "{k}");
            assert_eq!(of(Some(&format!("page.{k}.localhost"))), Host::Name(format!("page.{k}")));
            assert!(Open::default().open(&format!("page.{k}")));
        }
        assert_eq!(of(Some(&format!("page.{K}.localhost"))), Host::Refused, "a page κ not in the list");
        assert!(!Open::default().open(&format!("page.{K}")));
        assert_eq!(of(Some(&format!("pages.{}.localhost", PAGES[0].1))), Host::Refused);
    }

    #[test]
    fn every_label_is_63_or_fewer_and_the_host_253_or_fewer() {
        for host in [format!("space--1234567890.{K}.localhost"), format!("space--check.{K}.localhost")] {
            assert!(host.split('.').all(|label| label.len() <= LABEL_MOST), "{host}");
            assert!(host.len() <= HOST_MOST, "{host}");
            assert!(matches!(of(Some(&host)), Host::Name(_)), "{host}");
        }
        // The old form put the κ and the kind in one label, over 63: never answered.
        for host in [format!("{K}--space.localhost"), format!("{K}--space--8080.localhost"), format!("{K}--space--check.localhost")] {
            assert_eq!(of(Some(&host)), Host::Refused, "{host}");
        }
        assert_eq!(name_of(&format!("{}.{K}", "a".repeat(64))), None);
    }

    #[test]
    fn a_name_with_no_kind_or_an_unknown_one_is_refused() {
        for host in [
            format!("{K}.localhost"),
            format!("3000.{K}.localhost"),
            format!("check.{K}.localhost"),
            format!("app.{K}.localhost"),
            format!("spaces.{K}.localhost"),
            format!("SPACE.{K}.localhost"),
            format!("space--.{K}.localhost"),
            format!("space--a-b.{K}.localhost"),
            format!("space--3000--1.{K}.localhost"),
            format!("space--12345678901.{K}.localhost"),
            format!("space-3000.{K}.localhost"),
            format!("{K}.space.localhost"),
            format!("x.space.{K}.localhost"),
            format!("space..{K}.localhost"),
            "app.localhost".to_string(),
            "space.localhost".to_string(),
            "evil.com".to_string(),
            "localhost.evil.com".to_string(),
            format!("space.{K}.evil.com"),
            format!("space.{K}.localhost.evil.com"),
            format!("space.{}.localhost", &K[1..]),
            format!("space.{K}a.localhost"),
            format!("space.{}b.localhost", &K[..51]),
            format!("space.{}.localhost", K.to_uppercase()),
            format!("space.{}1.localhost", &K[..51]),
        ] {
            assert_eq!(of(Some(&host)), Host::Refused, "{host}");
        }
    }

    #[test]
    fn only_a_name_the_shell_opened_is_open() {
        let open = Open::default();
        let base = format!("space.{K}");
        assert!(!open.has(&base));
        assert!(!open.open(K), "no kind");
        assert!(!open.open(&format!("{K}--space")), "the old form");
        assert!(!open.open(&format!("space--3000.{K}")), "a part is not a name to open");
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
        let name = |i: usize| format!("space.{}{}{}q", &K[..49], &letters[i / 32..i / 32 + 1], &letters[i % 32..i % 32 + 1]);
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
