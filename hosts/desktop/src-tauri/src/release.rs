// The shell release the app carries, served by κ (docs/prompts/TAURI-GPUI-PROMPT.md 6.4, step 2a).
//
// hosts/desktop/release.mjs copies the shell the site serves offline into dist/ and writes dist/release.json, which
// names every file by its BLAKE3 label. Tauri embeds dist/ in the binary. build.rs takes the κ of release.json as the
// release root (HOLOGRAM_RELEASE_ROOT), so this binary holds one release and no other:
//   - the manifest is taken only when its own bytes have the root's κ;
//   - a file is served only when the manifest names its path and its bytes have the κ named there;
//   - any other path is not found (Tauri's own resolver would answer it with index.html; this one does not ask it).
// A binary built with no release (no dist/release.json) has no root, and the app opens the site instead.

use std::collections::BTreeMap;

/// The release root this binary was built with, or None when it carries no release.
pub const ROOT: Option<&str> = option_env!("HOLOGRAM_RELEASE_ROOT");

/// The κ of bytes, in the form the shell and hologram-compute name them (`blake3:` and 64 hex digits).
pub fn kappa(bytes: &[u8]) -> String {
    format!("blake3:{}", blake3::hash(bytes).to_hex())
}

#[derive(Debug, PartialEq, Eq)]
pub struct Release {
    /// The page the app opens, e.g. `agents.html`.
    pub entry: String,
    /// Each path the release serves, and the κ its bytes must have.
    pub files: BTreeMap<String, String>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Refusal {
    /// The manifest's bytes are not the root's.
    NotTheRoot,
    /// The manifest is not the release form.
    Malformed,
    /// The release names no such path.
    NotFound,
    /// The bytes served for a path are not the ones its κ names.
    Altered,
}

impl Release {
    /// The release in `manifest`, taken only when the manifest's κ is `root`.
    pub fn open(manifest: &[u8], root: &str) -> Result<Release, Refusal> {
        if kappa(manifest) != root {
            return Err(Refusal::NotTheRoot);
        }
        let value: serde_json::Value = serde_json::from_slice(manifest).map_err(|_| Refusal::Malformed)?;
        if value.get("schema").and_then(|s| s.as_str()) != Some("hologram/desktop-release/1") {
            return Err(Refusal::Malformed);
        }
        let entry = value.get("entry").and_then(|e| e.as_str()).ok_or(Refusal::Malformed)?.to_string();
        let mut files = BTreeMap::new();
        for (path, label) in value.get("files").and_then(|f| f.as_object()).ok_or(Refusal::Malformed)? {
            let label = label.as_str().ok_or(Refusal::Malformed)?;
            if !plain(path) || !label.starts_with("blake3:") || label.len() != 71 {
                return Err(Refusal::Malformed);
            }
            files.insert(path.clone(), label.to_string());
        }
        if !files.contains_key(&entry) {
            return Err(Refusal::Malformed);
        }
        Ok(Release { entry, files })
    }

    /// The release path a request's URL path names: no leading slash, percent-decoded, `/` itself the site's root
    /// page. None for a path that could name anything outside the release.
    pub fn path_of(url_path: &str) -> Option<String> {
        let decoded = percent_decode(url_path.trim_start_matches('/'))?;
        let path = if decoded.is_empty() { "index.html".to_string() } else { decoded };
        plain(&path).then_some(path)
    }

    /// The κ `path` must have, or NotFound.
    pub fn label(&self, path: &str) -> Result<&str, Refusal> {
        self.files.get(path).map(String::as_str).ok_or(Refusal::NotFound)
    }

    /// `bytes` as the release serves them at `path`: given back only when they are the ones its κ names.
    pub fn check<'b>(&self, path: &str, bytes: &'b [u8]) -> Result<&'b [u8], Refusal> {
        if kappa(bytes) == self.label(path)? {
            Ok(bytes)
        } else {
            Err(Refusal::Altered)
        }
    }
}

/// A relative path with no empty, `.` or `..` part and no backslash: it names a file under the release and nothing else.
fn plain(path: &str) -> bool {
    !path.is_empty() && !path.contains('\\') && path.split('/').all(|part| !part.is_empty() && part != "." && part != "..")
}

fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// The content type of a release path, by its extension: the module scripts must be served as JavaScript.
pub fn content_type(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "mjs" | "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "png" => "image/png",
        "txt" => "text/plain; charset=utf-8",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manifest(files: &[(&str, &[u8])]) -> Vec<u8> {
        let files: serde_json::Map<String, serde_json::Value> =
            files.iter().map(|(p, b)| (p.to_string(), serde_json::Value::String(kappa(b)))).collect();
        serde_json::to_vec(&serde_json::json!({ "schema": "hologram/desktop-release/1", "entry": "agents.html", "files": files })).unwrap()
    }

    #[test]
    fn kappa_is_the_shell_s_label() {
        // The same label hosts/web/hash.mjs gives the empty input.
        assert_eq!(kappa(b""), "blake3:af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262");
    }

    #[test]
    fn a_manifest_is_taken_only_under_its_root() {
        let m = manifest(&[("agents.html", b"<!doctype html>")]);
        let release = Release::open(&m, &kappa(&m)).unwrap();
        assert_eq!(release.entry, "agents.html");
        let mut other = m.clone();
        other.push(b' ');
        assert_eq!(Release::open(&other, &kappa(&m)), Err(Refusal::NotTheRoot));
    }

    #[test]
    fn a_file_is_served_only_with_the_bytes_its_kappa_names() {
        let m = manifest(&[("agents.html", b"<!doctype html>"), ("a.mjs", b"export {}")]);
        let release = Release::open(&m, &kappa(&m)).unwrap();
        assert_eq!(release.check("a.mjs", b"export {}"), Ok(&b"export {}"[..]));
        assert_eq!(release.check("a.mjs", b"export { planted }"), Err(Refusal::Altered));
        assert_eq!(release.check("b.mjs", b"export {}"), Err(Refusal::NotFound));
    }

    #[test]
    fn a_path_outside_the_release_is_never_named() {
        assert_eq!(Release::path_of("/agents.html").as_deref(), Some("agents.html"));
        assert_eq!(Release::path_of("/").as_deref(), Some("index.html"));
        assert_eq!(Release::path_of("/kernels/kernel.json").as_deref(), Some("kernels/kernel.json"));
        assert_eq!(Release::path_of("/a%20b.mjs").as_deref(), Some("a b.mjs"));
        for bad in ["/../secret", "/a/../../b", "/%2e%2e/x", "/a//b", "/./a", "/a\\b", "/%zz"] {
            assert_eq!(Release::path_of(bad), None, "{bad}");
        }
    }

    #[test]
    fn a_manifest_naming_a_path_outside_itself_is_refused() {
        let m = serde_json::to_vec(&serde_json::json!({ "schema": "hologram/desktop-release/1", "entry": "agents.html",
            "files": { "agents.html": kappa(b"x"), "../x": kappa(b"y") } })).unwrap();
        assert_eq!(Release::open(&m, &kappa(&m)), Err(Refusal::Malformed));
    }

    #[test]
    fn modules_are_served_as_javascript() {
        assert_eq!(content_type("agents.bundle.mjs"), "text/javascript; charset=utf-8");
        assert_eq!(content_type("kernels/holospace-kernel.holo"), "application/octet-stream");
        assert_eq!(content_type("machine-tls.wasm"), "application/wasm");
    }
}
