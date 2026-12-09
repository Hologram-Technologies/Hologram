// What a hologram:// link opens, as desktop/links.cjs had it on Electron: a page of Hologram's own origin, and nothing
// else. `hologram://open/agents.html?x` is `<home's origin>/agents.html?x`; `hologram://open` is the home, the window
// frame. The link comes
// from the OS (another program, the site's "Open the app" button), so it is only ever a path on Hologram's origin.
//
// The OS's `hologram:` links and the webview's own `hologram://localhost` (the release, src/release.rs) share a name
// only: the first is how the person's system starts or reaches this app, the second is never seen outside its webview.
use tauri::Url;

/// Hologram's window frame, the page the app opens (desktop-tauri/release.mjs names the same one).
const HOME: &str = "window-frame.html";

/// The page a link names on `home`'s origin, or None when it is not a hologram: link to a page of that origin.
pub fn page_of(link: &str, home: &Url) -> Option<Url> {
    let u = Url::parse(link).ok()?;
    if u.scheme() != "hologram" {
        return None;
    }
    let host = u.host_str().unwrap_or("");
    let rest = format!("{}{}", if host == "open" || host.is_empty() { String::new() } else { format!("/{host}") }, u.path());
    let rest = format!("/{}", rest.trim_start_matches('/'));
    let path = if rest == "/" { format!("/{}", crate::first_page(HOME)) } else { rest };
    let query = u.query().map(|q| format!("?{q}")).unwrap_or_default();
    let fragment = u.fragment().map(|f| format!("#{f}")).unwrap_or_default();
    let to = home.join(&format!("{path}{query}{fragment}")).ok()?;
    crate::same_origin(&to, home).then_some(to)
}

/// The hologram: link among a program's arguments, as Windows and Linux start the app with it.
pub fn link_in(args: &[String]) -> Option<&str> {
    args.iter().map(String::as_str).find(|a| a.starts_with("hologram:"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// desktop/links.cjs's own cases (shell/test/desktop-links.test.mjs), on each origin the app has.
    #[test]
    fn a_hologram_link_opens_hologram_s_page_its_home_when_it_names_none_and_nothing_outside_hologram() {
        for o in ["https://gethologram.ai", "http://hologram.localhost", "hologram://localhost"] {
            let home: Url = format!("{o}/window-frame.html").parse().unwrap();
            let page = |l: &str| page_of(l, &home).map(|u| u.to_string());
            assert_eq!(page("hologram://open").as_deref(), Some(format!("{o}/window-frame.html").as_str()), "{o}");
            assert_eq!(page("hologram://open/").as_deref(), Some(format!("{o}/window-frame.html").as_str()), "{o}");
            assert_eq!(page("hologram://open/agents.html?project=abc#x").as_deref(), Some(format!("{o}/agents.html?project=abc#x").as_str()), "{o}");
            assert_eq!(page("hologram://space.html").as_deref(), Some(format!("{o}/space.html").as_str()), "{o}");
            assert_eq!(page("hologram://open//evil.example/x").as_deref(), Some(format!("{o}/evil.example/x").as_str()), "a doubled slash stays a path of Hologram's: {o}");
            assert_eq!(page("https://evil.example/"), None);
            assert_eq!(page("javascript:alert(1)"), None);
            assert_eq!(page("not a link"), None);
        }
        assert_eq!(link_in(&["hologram-desktop.exe".into(), "hologram://open/space.html".into()]), Some("hologram://open/space.html"));
        assert_eq!(link_in(&["hologram-desktop".into(), "--dev".into()]), None);
    }
}
