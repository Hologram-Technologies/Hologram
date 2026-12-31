// What a hologram:// link opens, as desktop/links.cjs had it on Electron: a page of Hologram's own origin, and nothing
// else. `hologram://open/agents.html?x` is `<home's origin>/agents.html?x`; `hologram://open` is the home. The link comes
// from the OS (another program, the site's "Open the app" button), so it is only ever a path on Hologram's origin.
//
// The OS's `hologram:` links and the webview's own `hologram://localhost` (the release, src/release.rs) share a name
// only: the first is how the person's system starts or reaches this app, the second is never seen outside its webview.
// What a link names is the model's (model/foundation/interface/app/src/Links.lex.tex).
use crate::text_model::{link, page};
use tauri::Url;

/// The page a link names on `home`'s origin, or None when it is not a hologram: link to a page of that origin.
pub fn page_of(link: &str, home: &Url) -> Option<Url> {
    let u = Url::parse(link).ok()?;
    let to = home.join(&page(u.scheme(), u.host_str().unwrap_or(""), u.path(), u.query(), u.fragment()).text()?).ok()?;
    crate::same_origin(&to, home).then_some(to)
}

/// The hologram: link among a program's arguments, as Windows and Linux start the app with it.
pub fn link_in(args: &[String]) -> Option<String> {
    link(args).text()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// desktop/links.cjs's own cases (shell/test/desktop-links.test.mjs), on each origin the app has.
    #[test]
    fn a_hologram_link_opens_hologram_s_page_its_home_when_it_names_none_and_nothing_outside_hologram() {
        for o in ["https://gethologram.ai", "http://hologram.localhost", "hologram://localhost"] {
            let home: Url = format!("{o}/index.html").parse().unwrap();
            let page = |l: &str| page_of(l, &home).map(|u| u.to_string());
            assert_eq!(page("hologram://open").as_deref(), Some(format!("{o}/index.html").as_str()), "{o}");
            assert_eq!(page("hologram://open/").as_deref(), Some(format!("{o}/index.html").as_str()), "{o}");
            assert_eq!(page("hologram://open/agents.html?project=abc#x").as_deref(), Some(format!("{o}/agents.html?project=abc#x").as_str()), "{o}");
            assert_eq!(page("hologram://space.html").as_deref(), Some(format!("{o}/space.html").as_str()), "{o}");
            assert_eq!(page("hologram://open//evil.example/x").as_deref(), Some(format!("{o}/evil.example/x").as_str()), "a doubled slash stays a path of Hologram's: {o}");
            assert_eq!(page("https://evil.example/"), None);
            assert_eq!(page("javascript:alert(1)"), None);
            assert_eq!(page("not a link"), None);
        }
        assert_eq!(link_in(&["hologram-desktop.exe".into(), "hologram://open/space.html".into()]).as_deref(), Some("hologram://open/space.html"));
        assert_eq!(link_in(&["hologram-desktop".into(), "--dev".into()]), None);
    }
}
