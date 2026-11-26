//! The `holospace` suite: one test per scenario in `features/suites/holospace.feature`.
//!
//! The proofs are checked by the Lean kernel when `just vv` runs `prismpm verify`
//! on `app/`. What these tests hold fixed is the claim each proof is about: the
//! condition no request may meet, the theorem that states none does, and that a
//! kernel's word reaches that kernel's own judge. A weakened condition would
//! still verify, and would no longer be the claim its row makes. The pins are
//! data, in `features/suites/holospace.pins.tsv`: kernel, module, declaration,
//! and the text that declaration must contain.

fn read(path: &str) -> String {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    std::fs::read_to_string(root.join(path)).unwrap_or_else(|_| panic!("{path} is missing"))
}

/// The body of the top-level declaration named `name`, up to its closing brace.
fn declaration<'a>(model: &'a str, name: &str) -> &'a str {
    let start = model
        .find(&format!("\n  name: {name},\n"))
        .unwrap_or_else(|| panic!("{name} is not declared"));
    let end = model[start..]
        .find("\n}\n")
        .unwrap_or_else(|| panic!("{name} is not closed"));
    &model[start..start + end]
}

/// Every pin of `kernel` holds, and every theorem of `proofs` has one.
fn pinned(kernel: &str, proofs: &str) {
    let key = format!("{kernel}\t");
    let pins = read("features/suites/holospace.pins.tsv");
    let mut theorems = 0;
    for pin in pins.lines().filter(|pin| pin.starts_with(&key)) {
        let columns: Vec<&str> = pin.split('\t').collect();
        let [_, module, name, text] = columns[..] else {
            panic!("a pin has four columns: {pin}");
        };
        let source = read(&format!("app/src/{module}.lex.tex"));
        let found = declaration(&source, name);
        assert!(found.contains(text), "{name} of {module} changed:\n{found}");
        theorems += usize::from(text.starts_with("statement: "));
    }
    let all = read(&format!("app/src/{proofs}.lex.tex"))
        .matches("\ntheorem{\n")
        .count();
    assert!(
        all > 0 && theorems == all,
        "{theorems} of {all} theorems of {proofs} are pinned"
    );
}

/// `HK-01`: An app is answered verified exactly when its seal, members, provenance and acceptance vectors all pass and its signature is absent or valid, and blocked otherwise
#[test]
fn holospace_hk_01() {
    pinned("verdict", "HolospaceLaunchVerdictProofs");
}

/// `HK-02`: Bytes whose hash differs from the requested name are never accepted or re-keyed, and a SHA-256 name is re-keyed only at import
#[test]
fn holospace_hk_02() {
    pinned("admission", "HolospaceAdmissionProofs");
}

/// `HK-03`: A holospace is never allowed another holospace's private state, is always allowed its own, and never writes shared content
#[test]
fn holospace_hk_03() {
    pinned("isolation", "HolospaceIsolationProofs");
}

/// `HK-04`: Nothing is allowed without a grant except a holospace's read and write of its own storage, a denied request is always denied, and a network request through an extension or a node is never answered allow
#[test]
fn holospace_hk_04() {
    pinned("gate", "HolospaceCapabilityGateProofs");
}

/// `HK-05`: Start, suspend and resume are answered only in the phase each needs, resume only with the latest snapshot, and nothing follows terminate
#[test]
fn holospace_hk_05() {
    pinned("lifecycle", "HolospaceLifecycleProofs");
}

/// `HK-06`: The same architecture and definition digest give the same identity bytes, and a different architecture or digest always gives different ones
#[test]
fn holospace_hk_06() {
    pinned("identity", "HolospaceIdentity");
}

/// `HK-07`: A build replaces the running app exactly when it checked, every theorem was proved, every vector passed, its application κ derives from its manifest and it verified under the pinned toolchain; under another toolchain it is answered migrate, and otherwise the running app is kept
#[test]
fn holospace_hk_07() {
    pinned("build", "HolospaceBuildLoopProofs");
}

/// `HK-08`: A workspace operation is refused when its path escapes the workspace, a read is answered only for verified bytes, a change on a stale base is a conflict, and a write never exceeds the quota
#[test]
fn holospace_hk_08() {
    pinned("workspace", "HolospaceWorkspaceProofs");
}

/// `HK-09`: Prism IDE is answered only from a sandboxed frame, only for the holospace it was opened on, only for that holospace's files, builds and settings, and only when the capability gate allows; the store, keys and grants are never answered
#[test]
fn holospace_hk_09() {
    pinned("ide", "HolospaceIdeBoundaryProofs");
}
