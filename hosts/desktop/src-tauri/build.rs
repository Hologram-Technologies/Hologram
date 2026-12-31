// The release root (src/release.rs): the κ of dist/release.json, which hosts/desktop/release.mjs writes. A build with no
// release sets none, and the app opens the site.
#[path = "src/text_model.rs"]
mod text_model;

fn main() {
    let manifest = std::path::Path::new("../dist/release.json");
    println!("cargo:rerun-if-changed=../dist/release.json");
    println!("cargo:rerun-if-changed=../dist");
    if let Ok(bytes) = std::fs::read(manifest) {
        println!("cargo:rustc-env=HOLOGRAM_RELEASE_ROOT=blake3:{}", blake3::hash(&bytes).to_hex());
    }
    // The core's own commands, as the model names them (model/foundation/interface/app/src/Commands.lex.tex): Tauri makes an
    // `allow-…` permission for each, and capabilities/hologram.json and machine.json grant them to the release's own page alone.
    let print = |name| text_model::print(name).text().expect("the model prints it");
    let out = std::path::PathBuf::from(std::env::var("OUT_DIR").expect("cargo's folder"));
    std::fs::write(out.join("handler.rs"), print("handler")).expect("the handler's list, for src/lib.rs");
    std::fs::write(out.join("calls.rs"), print("calls")).expect("the outside calls, for src/lib.rs");
    let commands = print("commands").leak().lines().collect::<Vec<_>>().leak();
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands))).expect("the core's commands");
}
