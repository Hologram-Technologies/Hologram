// The release root (src/release.rs): the κ of dist/release.json, which desktop-tauri/release.mjs writes. A build with no
// release sets none, and the app opens the site.
fn main() {
    let manifest = std::path::Path::new("../dist/release.json");
    println!("cargo:rerun-if-changed=../dist/release.json");
    println!("cargo:rerun-if-changed=../dist");
    if let Ok(bytes) = std::fs::read(manifest) {
        println!("cargo:rustc-env=HOLOGRAM_RELEASE_ROOT=blake3:{}", blake3::hash(&bytes).to_hex());
    }
    // The core's own commands (src/browser.rs `COMMANDS`): Tauri makes an `allow-…` permission for each, and
    // capabilities/hologram.json grants them to the release's own page alone.
    let commands = &["browser_open", "browser_navigate", "browser_show", "browser_hide", "browser_back", "browser_forward", "browser_reload", "browser_close", "browser_snapshot", "browser_act"];
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands))).expect("the core's commands");
}
