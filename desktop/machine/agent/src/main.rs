//! Hologram's guest agent: started by the native initrd before it switches to the real root, it connects to the
//! host over vsock (port 1024) and runs the commands the host sends, each in its own session inside the real root,
//! with its stdout, stderr and exit status sent back as they come. It also offers the host's egress proxy on the
//! guest's 127.0.0.1:3128, and after a wake sets the clock and mounts /workspace again.
//!
//! It never listens on vsock itself, so nothing on the host can reach into the guest except through the frames the
//! monitor sends on the connection the agent opened.

use std::collections::HashMap;
use std::fs::File;
use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::fd::{AsRawFd, FromRawFd, RawFd};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::Duration;

#[path = "../../vmm/src/proto.rs"]
mod proto;

const HOST_CID: u32 = 2;

fn vsock_connect(port: u32) -> io::Result<File> {
    // SAFETY: plain socket calls; every result is checked and the fd is owned by the File from then on.
    unsafe {
        let fd = libc::socket(libc::AF_VSOCK, libc::SOCK_STREAM | libc::SOCK_CLOEXEC, 0);
        if fd < 0 {
            return Err(io::Error::last_os_error());
        }
        let mut addr: libc::sockaddr_vm = std::mem::zeroed();
        addr.svm_family = libc::AF_VSOCK as libc::sa_family_t;
        addr.svm_cid = HOST_CID;
        addr.svm_port = port;
        let r = libc::connect(fd, &addr as *const libc::sockaddr_vm as *const libc::sockaddr, std::mem::size_of::<libc::sockaddr_vm>() as u32);
        if r < 0 {
            let e = io::Error::last_os_error();
            libc::close(fd);
            return Err(e);
        }
        Ok(File::from_raw_fd(fd))
    }
}

/// Brings the loopback interface up (the initramfs has not).
fn loopback_up() {
    // SAFETY: an ioctl on a fresh datagram socket with a zeroed, NUL-terminated ifreq; results ignored beyond failure.
    unsafe {
        let s = libc::socket(libc::AF_INET, libc::SOCK_DGRAM | libc::SOCK_CLOEXEC, 0);
        if s < 0 {
            return;
        }
        let mut req: libc::ifreq = std::mem::zeroed();
        for (i, b) in b"lo\0".iter().enumerate() {
            req.ifr_name[i] = *b as libc::c_char;
        }
        if libc::ioctl(s, libc::SIOCGIFFLAGS as _, &mut req) == 0 {
            req.ifr_ifru.ifru_flags |= (libc::IFF_UP | libc::IFF_RUNNING) as libc::c_short;
            libc::ioctl(s, libc::SIOCSIFFLAGS as _, &req);
        }
        libc::close(s);
    }
}

type Out = Arc<Mutex<File>>;

fn send(out: &Out, kind: u8, id: u32, payload: &[u8]) {
    if let Ok(mut o) = out.lock() {
        let _ = o.write_all(&proto::frame(kind, id, payload));
    }
}

/// A command for the real root: chrooted there through the directory opened before the switch, in a session of its
/// own (so it can be ended as a group), killable by the out-of-memory killer as any process is.
/// The root a command runs in: PID 1's own root once PID 1 is the real system's (after the switch), else the fd init
/// opened on the mounted root. Reached through a /proc the agent opened at its start.
fn current_root(root: RawFd) -> RawFd {
    static PROC: std::sync::OnceLock<RawFd> = std::sync::OnceLock::new();
    let proc_fd = *PROC.get_or_init(|| {
        // SAFETY: opens /proc as a directory; -1 on failure.
        unsafe { libc::open(c"/proc".as_ptr(), libc::O_PATH | libc::O_DIRECTORY | libc::O_CLOEXEC) }
    });
    if proc_fd < 0 {
        return root;
    }
    // SAFETY: openat and fstat on fds this process owns, into zeroed stat buffers; results checked.
    unsafe {
        let p1 = libc::openat(proc_fd, c"1/root".as_ptr(), libc::O_PATH | libc::O_DIRECTORY | libc::O_CLOEXEC);
        if p1 < 0 {
            return root;
        }
        let (mut a, mut b): (libc::stat, libc::stat) = (std::mem::zeroed(), std::mem::zeroed());
        if libc::fstat(p1, &mut a) == 0 && libc::fstat(root, &mut b) == 0 && a.st_dev == b.st_dev {
            return p1;
        }
        libc::close(p1);
    }
    root
}

fn command(root: RawFd, cwd: &str, script: &str) -> Command {
    let mut c = Command::new("/bin/bash");
    c.arg("-c").arg(script);
    c.env_clear();
    for (k, v) in [
        ("PATH", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"),
        ("HOME", "/root"),
        ("TERM", "dumb"),
        ("LANG", "C.UTF-8"),
        ("DEBIAN_FRONTEND", "noninteractive"),
        ("PAGER", "cat"),
        ("http_proxy", "http://127.0.0.1:3128"),
        ("https_proxy", "http://127.0.0.1:3128"),
        ("HTTP_PROXY", "http://127.0.0.1:3128"),
        ("HTTPS_PROXY", "http://127.0.0.1:3128"),
    ] {
        c.env(k, v);
    }
    let cwd = std::ffi::CString::new(if cwd.is_empty() { "/" } else { cwd }).unwrap_or_default();
    // SAFETY: runs in the forked child before exec, using only async-signal-safe calls (fchdir, chroot, chdir,
    // setsid, open/write/close).
    unsafe {
        c.pre_exec(move || {
            let errno = || io::Error::last_os_error().raw_os_error().unwrap_or(0);
            if libc::fchdir(root) != 0 {
                return Err(io::Error::from_raw_os_error(1000 + errno()));
            }
            if libc::chroot(c".".as_ptr()) != 0 {
                return Err(io::Error::from_raw_os_error(2000 + errno()));
            }
            if libc::chdir(cwd.as_ptr()) != 0 {
                libc::chdir(c"/".as_ptr());
            }
            libc::setsid();
            let fd = libc::open(c"/proc/self/oom_score_adj".as_ptr(), libc::O_WRONLY);
            if fd >= 0 {
                libc::write(fd, b"0".as_ptr() as *const libc::c_void, 1);
                libc::close(fd);
            }
            Ok(())
        });
    }
    c
}

fn run(root: RawFd, out: Out, groups: Arc<Mutex<HashMap<u32, i32>>>, id: u32, cwd: String, script: String) {
    let at = current_root(root);
    let spawned = command(at, &cwd, &script).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn();
    if at != root {
        // SAFETY: closes the fd current_root opened for this command; the child has its own copy until exec.
        unsafe { libc::close(at) };
    }
    let mut child = match spawned {
        Ok(c) => c,
        Err(e) => {
            // SAFETY: faccessat on the root fd this agent holds, with NUL-terminated literals.
            let (bash, ld) = unsafe { (libc::faccessat(root, c"bin/bash".as_ptr(), libc::X_OK, 0), libc::faccessat(root, c"lib64/ld-linux-x86-64.so.2".as_ptr(), libc::F_OK, 0)) };
            send(&out, proto::FAILED, id, format!("holo-agent: {e} (bin/bash {bash}, ld.so {ld})\n").as_bytes());
            send(&out, proto::EXIT, id, &127i32.to_le_bytes());
            return;
        }
    };
    if let Ok(mut g) = groups.lock() {
        g.insert(id, child.id() as i32);
    }
    let pipe = |mut r: Box<dyn Read + Send>, kind: u8, out: Out| {
        std::thread::spawn(move || {
            let mut buf = vec![0u8; 64 * 1024];
            loop {
                match r.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => send(&out, kind, id, &buf[..n]),
                }
            }
        })
    };
    // stdin: an empty pipe, closed at once (the agent's own root has no /dev/null after the switch).
    drop(child.stdin.take());
    let a = child.stdout.take().map(|s| pipe(Box::new(s), proto::STDOUT, out.clone()));
    let b = child.stderr.take().map(|s| pipe(Box::new(s), proto::STDERR, out.clone()));
    let status = child.wait();
    for t in [a, b].into_iter().flatten() {
        let _ = t.join();
    }
    if let Ok(mut g) = groups.lock() {
        g.remove(&id);
    }
    let code = match status {
        Ok(s) => s.code().unwrap_or_else(|| 128 + s.signal().unwrap_or(0)),
        Err(_) => 255,
    };
    send(&out, proto::EXIT, id, &code.to_le_bytes());
}

fn set_time(ns: u64) {
    let ts = libc::timespec { tv_sec: (ns / 1_000_000_000) as _, tv_nsec: (ns % 1_000_000_000) as _ };
    // SAFETY: a valid timespec by reference.
    unsafe { libc::clock_settime(libc::CLOCK_REALTIME, &ts) };
}

/// The guest's side of the egress proxy: each local connection becomes a vsock connection to the host's proxy.
fn proxy() {
    let Ok(listener) = TcpListener::bind("127.0.0.1:3128") else { return };
    for conn in listener.incoming().flatten() {
        std::thread::spawn(move || {
            let Ok(up) = vsock_connect(proto::PROXY_PORT) else { return };
            let (Ok(mut up_r), Ok(mut down_w)) = (up.try_clone(), conn.try_clone()) else { return };
            let mut up_w = up;
            let mut down_r = conn;
            let t = std::thread::spawn(move || {
                let _ = io::copy(&mut up_r, &mut down_w);
                let _ = down_w.shutdown(std::net::Shutdown::Both);
            });
            let _ = io::copy(&mut down_r, &mut up_w);
            // SAFETY: shutdown on the vsock fd this thread owns.
            unsafe { libc::shutdown(up_w.as_raw_fd(), libc::SHUT_WR) };
            let _ = t.join();
            let _: Option<TcpStream> = None;
        });
    }
}

fn serve(root: RawFd, conn: File) -> io::Result<()> {
    let out: Out = Arc::new(Mutex::new(conn.try_clone()?));
    let groups: Arc<Mutex<HashMap<u32, i32>>> = Arc::default();
    send(&out, proto::HELLO, 0, &[]);
    let mut conn = conn;
    let mut buf = Vec::new();
    let mut chunk = vec![0u8; 64 * 1024];
    loop {
        let n = conn.read(&mut chunk)?;
        if n == 0 {
            return Ok(());
        }
        buf.extend_from_slice(&chunk[..n]);
        let frames = proto::frames(&mut buf).map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "bad frame"))?;
        for (kind, id, payload) in frames {
            match kind {
                proto::RUN => {
                    let mut parts = payload.splitn(2, |b| *b == 0);
                    let cwd = String::from_utf8_lossy(parts.next().unwrap_or(b"/")).into_owned();
                    let script = String::from_utf8_lossy(parts.next().unwrap_or(b"")).into_owned();
                    let (out, groups) = (out.clone(), groups.clone());
                    std::thread::spawn(move || run(root, out, groups, id, cwd, script));
                }
                proto::KILL => {
                    let pgid = groups.lock().ok().and_then(|g| g.get(&id).copied());
                    if let Some(p) = pgid {
                        // SAFETY: signals to a process group this agent started.
                        unsafe { libc::kill(-p, libc::SIGTERM) };
                        let groups = groups.clone();
                        std::thread::spawn(move || {
                            std::thread::sleep(Duration::from_secs(2));
                            if groups.lock().map(|g| g.contains_key(&id)).unwrap_or(false) {
                                // SAFETY: as above.
                                unsafe { libc::kill(-p, libc::SIGKILL) };
                            }
                        });
                    }
                }
                proto::SET_TIME => {
                    if let Ok(b) = payload.get(..8).unwrap_or(&[]).try_into() {
                        set_time(u64::from_le_bytes(b));
                    }
                }
                proto::REMOUNT => {
                    let (out, groups) = (out.clone(), groups.clone());
                    std::thread::spawn(move || {
                        run(root, out, groups, id, "/".into(), "umount -l /workspace 2>/dev/null; mount -t 9p -o trans=virtio,version=9p2000.L,msize=262144 workspace /workspace".into())
                    });
                }
                proto::PING => send(&out, proto::PONG, id, &[]),
                _ => {}
            }
        }
    }
}

fn main() {
    // The real root, opened by init before the switch (`--root-fd 3`), or a path to open now.
    let args: Vec<String> = std::env::args().collect();
    let root_fd: RawFd = match args.get(1).map(String::as_str) {
        Some("--root-fd") => args.get(2).and_then(|n| n.parse().ok()).unwrap_or(3),
        other => {
            let path = other.unwrap_or("/newroot");
            match File::open(path) {
                Ok(f) => {
                    let fd = f.as_raw_fd();
                    std::mem::forget(f);
                    fd
                }
                Err(e) => {
                    eprintln!("holo-agent: {path}: {e}");
                    std::process::exit(1)
                }
            }
        }
    };
    // SAFETY: marks an fd this process owns close-on-exec (commands reach the root through fchdir before exec).
    unsafe { libc::fcntl(root_fd, libc::F_SETFD, libc::FD_CLOEXEC) };
    // Opens /proc now, while init still has it mounted.
    let _ = current_root(root_fd);
    loopback_up();
    std::thread::spawn(proxy);
    loop {
        match vsock_connect(proto::AGENT_PORT) {
            Ok(conn) => {
                let _ = serve(root_fd, conn);
            }
            Err(_) => std::thread::sleep(Duration::from_millis(20)),
        }
        std::thread::sleep(Duration::from_millis(5));
    }
}
