//! Guest disk checks for the desktop's hologram-hv pin. Built by CI against that pin.
use std::path::PathBuf;
use std::time::Duration;

use hologram_hv::kvm::native::NativeMachine;
use hologram_hv::machine::{Config, Machine};
use hologram_hv::{base, Window};

fn env(name: &str) -> PathBuf {
    PathBuf::from(std::env::var_os(name).unwrap_or_else(|| panic!("{name}")))
}

fn open() -> NativeMachine {
    let store = env("HV_STORE");
    let disk = env("HV_DISK");
    let disk_dir = env("HV_DISK_DIR");
    std::fs::create_dir_all(&store).unwrap();
    std::fs::create_dir_all(&disk_dir).unwrap();
    let base_label = if let Ok(saved) = std::fs::read_to_string(store.join("base")) {
        hologram_hv::Snapshot::from_bytes(saved.trim().as_bytes()).unwrap()
    } else {
        let (k, _) = base::import(
            &store,
            &env("HV_VMLINUZ"),
            &env("HV_AGENT"),
            &env("HV_MODULES"),
            &disk,
        )
        .unwrap_or_else(|e| panic!("import: {e}"));
        std::fs::write(store.join("base"), k.as_str()).unwrap();
        k
    };
    let mut base = base::load_base(&store, &base_label).unwrap_or_else(|e| panic!("load: {e}"));
    base.disk_path = disk;
    let mut cfg = Config::default();
    cfg.mem_mib = 1024;
    cfg.vcpus = 1;
    cfg.store = store;
    cfg.scratch = env("HV_SCRATCH");
    cfg.disk_dir = Some(disk_dir);
    cfg.image = Some(base.disk);
    cfg.echo_console = true;
    std::fs::create_dir_all(&cfg.scratch).unwrap();
    let mut m = NativeMachine::new(cfg, base);
    m.wake(Window::Own, None)
        .unwrap_or_else(|e| panic!("wake: {e}"));
    m
}

fn run(m: &mut NativeMachine, cmd: &str) -> (i32, String) {
    let out = m
        .run(Window::Own, cmd, "", Duration::from_secs(120))
        .unwrap_or_else(|e| panic!("run: {e}"));
    (
        out.exit_code,
        String::from_utf8_lossy(&out.stdout).into_owned(),
    )
}

fn main() {
    let mode = std::env::args()
        .nth(1)
        .expect("write-hold, read, absent, or clean-sleep");
    let mut m = open();
    match mode.as_str() {
        "write-hold" => {
            let mark = std::env::var("HV_MARK").expect("HV_MARK");
            let (code, wrote) = run(
                &mut m,
                &format!("echo {mark} > /root/pin-file && sync && cat /root/pin-file"),
            );
            if code != 0 || !wrote.contains(&mark) {
                eprintln!("SYNC_FAILED code={code} out={wrote}");
                std::process::exit(2);
            }
            println!("READY {mark}");
            let _ = std::io::Write::flush(&mut std::io::stdout());
            std::thread::sleep(Duration::from_secs(600));
        }
        "clean-sleep" => {
            let mark = std::env::var("HV_MARK").expect("HV_MARK");
            let (code, wrote) = run(
                &mut m,
                &format!("echo {mark} > /root/pin-file && cat /root/pin-file"),
            );
            assert_eq!(code, 0, "guest did not write {mark}: {wrote}");
            assert!(wrote.contains(&mark), "guest did not write {mark}: {wrote}");
            m.sleep(Window::Own)
                .unwrap_or_else(|e| panic!("sleep: {e}"));
            println!("CLEAN_SLEEP {mark}");
        }
        "read" => {
            let mark = std::env::var("HV_MARK").expect("HV_MARK");
            let (_, got) = run(&mut m, "cat /root/pin-file");
            println!("READ {}", got.trim());
            assert!(got.contains(&mark), "file missing or changed: {got}");
            m.sleep(Window::Own).ok();
        }
        "absent" => {
            let mark = std::env::var("HV_MARK").expect("HV_MARK");
            let (_, got) = run(&mut m, "cat /root/pin-file || true");
            println!("READ {}", got.trim());
            assert!(
                !got.contains(&mark),
                "the old pin kept a synced file across the kill: {got}"
            );
            m.sleep(Window::Own).ok();
        }
        other => panic!("unknown mode {other}"),
    }
}
