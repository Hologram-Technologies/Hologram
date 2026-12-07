// The release root (src/release.rs): the κ of dist/release.json, which desktop-tauri/release.mjs writes. A build with no
// release sets none, and the app opens the site.
fn main() {
    let manifest = std::path::Path::new("../dist/release.json");
    println!("cargo:rerun-if-changed=../dist/release.json");
    println!("cargo:rerun-if-changed=../dist");
    if let Ok(bytes) = std::fs::read(manifest) {
        println!("cargo:rustc-env=HOLOGRAM_RELEASE_ROOT=blake3:{}", blake3::hash(&bytes).to_hex());
    }
    tauri_build::build()
}
