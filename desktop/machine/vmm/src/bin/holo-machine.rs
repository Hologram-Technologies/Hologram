//! A command line over the crate, for trying a machine and measuring it.
//!
//!   holo-machine run   --kernel K --initrd I --disk D --state S --workspace W [--cpus 4] [--mem 2048] [--egress a,b]
//!                      [--console] [--sandbox off] [-- COMMAND]
//!   holo-machine sleep ...same...                       wake, wait for the agent, sleep to S
//!   holo-machine bench ...same...                       the table in docs/NATIVE-MACHINE.md, as JSON lines
//!   holo-machine capability [LABEL]                     the Tauri capability the model grants

use holo_machine::{policy, Config, Machine, Window};
use std::path::PathBuf;
use std::time::{Duration, Instant};

/// Until systemd says the system is up (its bus may not be there yet when the agent first answers).
const SETTLE: &str = "until s=$(systemctl is-system-running 2>/dev/null) && case $s in running|degraded) true;; *) false;; esac; do sleep 0.05; done; echo $s; cat /proc/uptime";

const WORKLOAD: &str = "perl -e 'my @p; N: for my $n (2..30000) { for my $q (@p) { last if $q*$q > $n; next N if $n % $q == 0 } push @p, $n }'; gzip -c /usr/bin/perl >/dev/null; find /usr/share -xdev | wc -l >/dev/null";

struct Args {
    cfg: Config,
    console: bool,
    command: Option<String>,
}

fn usage() -> ! {
    eprintln!("usage: holo-machine run|sleep|bench --kernel K [--initrd I] --disk D --state S --workspace W [--cpus N] [--mem MiB] [--egress hosts] [--cmdline extra] [--console] [--sandbox off] [--store DIR] [--from LABEL] [-- COMMAND]\n       holo-machine capability [LABEL]");
    std::process::exit(64)
}

fn parse(mut it: impl Iterator<Item = String>) -> Args {
    let (mut kernel, mut initrd, mut disk, mut state, mut workspace) = (None, None, None, None, None);
    let (mut store, mut from): (Option<PathBuf>, Option<String>) = (None, None);
    let (mut cpus, mut mem, mut egress, mut cmdline, mut console, mut sandbox, mut command) = (4u8, 2048u32, Vec::new(), String::new(), false, true, None);
    while let Some(a) = it.next() {
        let mut val = || it.next().unwrap_or_else(|| usage());
        match a.as_str() {
            "--kernel" => kernel = Some(PathBuf::from(val())),
            "--initrd" => initrd = Some(PathBuf::from(val())),
            "--disk" => disk = Some(PathBuf::from(val())),
            "--state" => state = Some(PathBuf::from(val())),
            "--workspace" => workspace = Some(PathBuf::from(val())),
            "--cpus" => cpus = val().parse().unwrap_or_else(|_| usage()),
            "--mem" => mem = val().parse().unwrap_or_else(|_| usage()),
            "--egress" => egress = val().split(',').filter(|s| !s.is_empty()).map(String::from).collect(),
            "--cmdline" => cmdline = val(),
            "--sandbox" => sandbox = val() != "off",
            "--console" => console = true,
            "--store" => store = Some(PathBuf::from(val())),
            "--from" => from = Some(val()),
            "--" => {
                command = Some(it.collect::<Vec<_>>().join(" "));
                break;
            }
            _ => usage(),
        }
    }
    let (Some(kernel), Some(disk), Some(state), Some(workspace)) = (kernel, disk, state, workspace) else { usage() };
    let mut cfg = Config::new(kernel, initrd, disk, state, workspace);
    cfg.cpus = cpus;
    cfg.memory_mib = mem;
    cfg.egress = egress;
    cfg.cmdline = cmdline;
    cfg.sandbox = sandbox;
    if let Some(s) = store {
        cfg.store = s;
    }
    cfg.from = from;
    Args { cfg, console, command }
}

fn ms(d: Duration) -> f64 {
    (d.as_secs_f64() * 1e6).round() / 1e3
}

fn wake(m: &Machine, console: bool) -> (Duration, Duration, bool) {
    if console {
        if let Ok(c) = m.console(Window::Own) {
            c.listen(Box::new(|b| {
                use std::io::Write;
                let _ = std::io::stderr().write_all(b);
            }));
        }
    }
    let t = Instant::now();
    let woke = m.wake(Window::Own).unwrap_or_else(|e| {
        eprintln!("wake: {e}");
        std::process::exit(1)
    });
    let ready = m.ready(Duration::from_secs(60)).unwrap_or_else(|e| {
        eprintln!("the guest agent did not connect: {e}");
        if let Ok(c) = m.console(Window::Own) {
            eprintln!("--- console ---\n{}", String::from_utf8_lossy(&c.recent()));
        }
        std::process::exit(1)
    });
    (woke.started, ready - t, woke.restored)
}

fn show(out: &holo_machine::Output) {
    use std::io::Write;
    let _ = std::io::stdout().write_all(&out.stdout);
    let _ = std::io::stderr().write_all(&out.stderr);
}

fn main() {
    let mut argv = std::env::args().skip(1);
    let verb = argv.next().unwrap_or_else(|| usage());
    if verb == "probe" {
        let hv = holo_machine::hypervisor_available();
        println!("hypervisor: {hv}");
        println!("engine (app present, person allowed): {:?}", policy::engine_for(true, hv, true));
        #[cfg(windows)]
        if hv {
            match holo_machine::windows::probe(4) {
                Ok(()) => println!("WHP: a 4-processor partition was created and set up"),
                Err(e) => println!("WHP: {e}"),
            }
        }
        return;
    }
    if verb == "capability" {
        println!("{}", policy::tauri_capability(&argv.next().unwrap_or_else(|| "main".into())));
        return;
    }
    let args = parse(argv);
    let m = Machine::new(args.cfg.clone());
    match verb.as_str() {
        "run" => {
            let (started, ready, restored) = wake(&m, args.console);
            eprintln!("{} in {:.1} ms; agent ready at {:.1} ms", if restored { "restored" } else { "booted" }, ms(started), ms(ready));
            let cmd = args.command.unwrap_or_else(|| "uname -a; cat /etc/os-release | head -1; nproc; free -m | head -2".into());
            let repeat: u32 = std::env::var("HOLO_REPEAT").ok().and_then(|v| v.parse().ok()).unwrap_or(1);
            for i in 0..repeat {
                if i > 0 {
                    std::thread::sleep(Duration::from_millis(200));
                }
                let t = Instant::now();
                match m.run(Window::Own, &cmd, "/workspace", Duration::from_secs(600)) {
                    Ok(out) => {
                        show(&out);
                        eprintln!("exit {:?} in {:.1} ms", out.exit, ms(t.elapsed()));
                    }
                    Err(e) => eprintln!("run: {e}"),
                }
            }
            m.stop();
        }
        "sleep" => {
            let (started, ready, restored) = wake(&m, args.console);
            eprintln!("{} in {:.1} ms; agent ready at {:.1} ms", if restored { "restored" } else { "booted" }, ms(started), ms(ready));
            if let Some(cmd) = args.command {
                if let Ok(out) = m.run(Window::Own, &cmd, "/workspace", Duration::from_secs(600)) {
                    show(&out);
                }
            }
            match m.sleep(Window::Own) {
                Ok(s) => {
                    eprintln!("asleep in {:.1} ms: {} pieces labelled, {} new", ms(s.took), s.pieces_labelled, s.pieces_new);
                    println!("{}", s.label);
                }
                Err(e) => eprintln!("sleep: {e}"),
            }
        }
        "bench" => bench(&m, args.console),
        _ => usage(),
    }
}

fn line(k: &str, v: String) {
    println!("{{\"measure\":\"{k}\",\"value\":{v}}}");
}

fn bench(m: &Machine, console: bool) {
    let (started, ready, restored) = wake(m, console);
    line(if restored { "restore_to_agent_ms" } else { "cold_boot_to_agent_ms" }, format!("{:.1}", ms(ready)));
    line("vcpus_running_ms", format!("{:.1}", ms(started)));
    let run = |cmd: &str| {
        let t = Instant::now();
        let out = m.run(Window::Own, cmd, "/root", Duration::from_secs(900)).unwrap_or_else(|e| {
            eprintln!("run {cmd}: {e}");
            std::process::exit(1)
        });
        if out.exit != Some(0) {
            eprintln!("{cmd}: exit {:?}\n{}", out.exit, String::from_utf8_lossy(&out.stderr));
        }
        (t.elapsed(), out)
    };
    let (echo, _) = run("echo ready");
    line("first_command_ms", format!("{:.1}", ms(echo)));
    // Wait for the guest's own boot to settle before timing work (systemd starts its services meanwhile).
    let (settled, out) = run(SETTLE);
    line("systemd_settled_ms", format!("{:.1}", ms(ready + settled)));
    eprintln!("guest: {}", String::from_utf8_lossy(&out.stdout).trim());
    let (cold, _) = run(WORKLOAD);
    line("workload_first_s", format!("{:.3}", cold.as_secs_f64()));
    let (hot, _) = run(WORKLOAD);
    line("workload_again_s", format!("{:.3}", hot.as_secs_f64()));
    let (sha, _) = run("head -c 16777216 /dev/zero | sha256sum >/dev/null");
    line("sha256_16mb_s", format!("{:.3}", sha.as_secs_f64()));
    let (dd, _) = run("dd if=/dev/zero of=/root/w bs=1M count=256 conv=fsync status=none; rm -f /root/w");
    line("write_256mb_fsync_s", format!("{:.3}", dd.as_secs_f64()));
    let (ws, out) = run("echo hello > /workspace/from-guest && cat /workspace/from-guest");
    line("workspace_roundtrip_ms", format!("{:.1}", ms(ws)));
    eprintln!("workspace: {}", String::from_utf8_lossy(&out.stdout).trim());
    if let Some(b) = m.monitor_bytes() {
        line("monitor_rss_mib", format!("{:.2}", b as f64 / 1048576.0));
    }
    let s = m.sleep(Window::Own).unwrap_or_else(|e| {
        eprintln!("sleep: {e}");
        std::process::exit(1)
    });
    line("sleep_ms", format!("{:.1}", ms(s.took)));
    line("sleep_pieces_labelled", s.pieces_labelled.to_string());
    line("sleep_pieces_new", s.pieces_new.to_string());
    let (started, ready, restored) = wake(m, false);
    assert!(restored, "the wake after a sleep must restore");
    line("restore_vcpus_running_ms", format!("{:.1}", ms(started)));
    line("restore_to_agent_ms", format!("{:.1}", ms(ready)));
    let (echo, out) = run("cat /workspace/from-guest; date -u +%s");
    line("restore_first_command_ms", format!("{:.1}", ms(echo)));
    eprintln!("after wake: {}", String::from_utf8_lossy(&out.stdout).trim().replace('\n', " | "));
    let (hot2, _) = run(WORKLOAD);
    line("workload_after_wake_s", format!("{:.3}", hot2.as_secs_f64()));
    if let Some(b) = m.monitor_bytes() {
        line("monitor_rss_after_wake_mib", format!("{:.2}", b as f64 / 1048576.0));
    }
    m.stop();
}
