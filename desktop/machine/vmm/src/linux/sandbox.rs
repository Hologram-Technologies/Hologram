//! The monitor confines itself once the machine is set up.
//!
//! Landlock: the vCPU threads (and every thread they start: the 9p server runs on them, the egress proxy's threads
//! come from them) can open no host file except the published pieces (read only), the machine's state folder and the
//! shared folder, plus what name resolution reads. So whatever the guest asks of the 9p server, `..` and symbolic
//! links included, it reaches nothing else of the host's.
//!
//! seccomp: the vCPU threads may make only the system calls a monitor needs. Anything else ends the process.
//! `HOLO_SECCOMP=log` logs instead of killing, to find what a new path needs.

use crate::Config;
use landlock::{path_beneath_rules, Access, AccessFs, Ruleset, RulesetAttr, RulesetCreatedAttr, RulesetStatus, ABI};
use seccompiler::{BpfProgram, SeccompAction, SeccompFilter, TargetArch};
use std::collections::BTreeMap;
use std::io;

fn other(e: impl std::fmt::Display) -> io::Error {
    io::Error::other(e.to_string())
}

/// Restricts the calling thread and every thread it starts from then on.
pub fn landlock(cfg: &Config) -> io::Result<RulesetStatus> {
    let abi = ABI::V2;
    let mut read: Vec<&std::path::Path> = vec![cfg.disk.as_path(), cfg.kernel.as_path()];
    if let Some(i) = &cfg.initrd {
        read.push(i.as_path());
    }
    let system = ["/proc", "/etc/resolv.conf", "/etc/hosts", "/etc/nsswitch.conf", "/etc/gai.conf", "/etc/host.conf", "/usr/lib", "/lib", "/lib64"];
    let system: Vec<&str> = system.into_iter().filter(|p| std::path::Path::new(p).exists()).collect();
    let status = Ruleset::default()
        .handle_access(AccessFs::from_all(abi))
        .map_err(other)?
        .create()
        .map_err(other)?
        .add_rules(path_beneath_rules(&read, AccessFs::from_read(abi)))
        .map_err(other)?
        .add_rules(path_beneath_rules(&system, AccessFs::from_read(abi)))
        .map_err(other)?
        .add_rules(path_beneath_rules([&cfg.state, &cfg.workspace, &cfg.store], AccessFs::from_all(abi)))
        .map_err(other)?
        .restrict_self()
        .map_err(other)?;
    Ok(status.ruleset)
}

const ALLOWED: &[&str] = &[
    // KVM and devices
    "ioctl", "read", "write", "readv", "writev", "pread64", "pwrite64", "preadv", "pwritev", "lseek", "close", "fsync", "fdatasync",
    // memory, signals, time, threads
    "futex", "mmap", "munmap", "mremap", "madvise", "mprotect", "brk", "rt_sigreturn", "rt_sigprocmask", "rt_sigaction", "sigaltstack",
    "exit", "exit_group", "clock_gettime", "clock_nanosleep", "nanosleep", "sched_yield", "getpid", "gettid", "getrandom", "clone", "clone3",
    "set_robust_list", "rseq", "prctl", "sched_getaffinity", "restart_syscall", "tgkill",
    // the 9p server
    "openat", "rename", "fstat", "newfstatat", "statx", "statfs", "fstatfs", "getdents64", "mkdirat", "unlinkat", "renameat", "renameat2", "linkat",
    "symlinkat", "readlinkat", "fchmod", "fchmodat", "fchown", "fchownat", "utimensat", "ftruncate", "fallocate", "fcntl", "dup", "dup3",
    "mknodat", "faccessat", "faccessat2", "fgetxattr", "fsetxattr", "flistxattr", "fremovexattr", "getxattr", "lgetxattr", "listxattr",
    "llistxattr", "setxattr", "lsetxattr", "removexattr", "lremovexattr", "sync_file_range",
    // the egress proxy (sockets and name resolution)
    "socket", "connect", "sendto", "recvfrom", "sendmsg", "recvmsg", "sendmmsg", "shutdown", "getsockopt", "setsockopt", "getsockname",
    "getpeername", "bind", "poll", "ppoll", "uname",
];

fn syscall_number(name: &str) -> Option<i64> {
    Some(match name {
        "read" => libc::SYS_read,
        "write" => libc::SYS_write,
        "readv" => libc::SYS_readv,
        "writev" => libc::SYS_writev,
        "pread64" => libc::SYS_pread64,
        "pwrite64" => libc::SYS_pwrite64,
        "preadv" => libc::SYS_preadv,
        "pwritev" => libc::SYS_pwritev,
        "lseek" => libc::SYS_lseek,
        "close" => libc::SYS_close,
        "fsync" => libc::SYS_fsync,
        "fdatasync" => libc::SYS_fdatasync,
        "ioctl" => libc::SYS_ioctl,
        "futex" => libc::SYS_futex,
        "mmap" => libc::SYS_mmap,
        "munmap" => libc::SYS_munmap,
        "mremap" => libc::SYS_mremap,
        "madvise" => libc::SYS_madvise,
        "mprotect" => libc::SYS_mprotect,
        "brk" => libc::SYS_brk,
        "rt_sigreturn" => libc::SYS_rt_sigreturn,
        "rt_sigprocmask" => libc::SYS_rt_sigprocmask,
        "rt_sigaction" => libc::SYS_rt_sigaction,
        "sigaltstack" => libc::SYS_sigaltstack,
        "exit" => libc::SYS_exit,
        "exit_group" => libc::SYS_exit_group,
        "clock_gettime" => libc::SYS_clock_gettime,
        "clock_nanosleep" => libc::SYS_clock_nanosleep,
        "nanosleep" => libc::SYS_nanosleep,
        "sched_yield" => libc::SYS_sched_yield,
        "getpid" => libc::SYS_getpid,
        "gettid" => libc::SYS_gettid,
        "getrandom" => libc::SYS_getrandom,
        "clone" => libc::SYS_clone,
        "clone3" => libc::SYS_clone3,
        "set_robust_list" => libc::SYS_set_robust_list,
        "rseq" => libc::SYS_rseq,
        "prctl" => libc::SYS_prctl,
        "sched_getaffinity" => libc::SYS_sched_getaffinity,
        "restart_syscall" => libc::SYS_restart_syscall,
        "tgkill" => libc::SYS_tgkill,
        "openat" => libc::SYS_openat,
        "rename" => libc::SYS_rename,
        "fstat" => libc::SYS_fstat,
        "newfstatat" => libc::SYS_newfstatat,
        "statx" => libc::SYS_statx,
        "statfs" => libc::SYS_statfs,
        "fstatfs" => libc::SYS_fstatfs,
        "getdents64" => libc::SYS_getdents64,
        "mkdirat" => libc::SYS_mkdirat,
        "unlinkat" => libc::SYS_unlinkat,
        "renameat" => libc::SYS_renameat,
        "renameat2" => libc::SYS_renameat2,
        "linkat" => libc::SYS_linkat,
        "symlinkat" => libc::SYS_symlinkat,
        "readlinkat" => libc::SYS_readlinkat,
        "fchmod" => libc::SYS_fchmod,
        "fchmodat" => libc::SYS_fchmodat,
        "fchown" => libc::SYS_fchown,
        "fchownat" => libc::SYS_fchownat,
        "utimensat" => libc::SYS_utimensat,
        "ftruncate" => libc::SYS_ftruncate,
        "fallocate" => libc::SYS_fallocate,
        "fcntl" => libc::SYS_fcntl,
        "dup" => libc::SYS_dup,
        "dup3" => libc::SYS_dup3,
        "mknodat" => libc::SYS_mknodat,
        "faccessat" => libc::SYS_faccessat,
        "faccessat2" => libc::SYS_faccessat2,
        "fgetxattr" => libc::SYS_fgetxattr,
        "fsetxattr" => libc::SYS_fsetxattr,
        "flistxattr" => libc::SYS_flistxattr,
        "fremovexattr" => libc::SYS_fremovexattr,
        "getxattr" => libc::SYS_getxattr,
        "lgetxattr" => libc::SYS_lgetxattr,
        "listxattr" => libc::SYS_listxattr,
        "llistxattr" => libc::SYS_llistxattr,
        "setxattr" => libc::SYS_setxattr,
        "lsetxattr" => libc::SYS_lsetxattr,
        "removexattr" => libc::SYS_removexattr,
        "lremovexattr" => libc::SYS_lremovexattr,
        "sync_file_range" => libc::SYS_sync_file_range,
        "socket" => libc::SYS_socket,
        "connect" => libc::SYS_connect,
        "sendto" => libc::SYS_sendto,
        "recvfrom" => libc::SYS_recvfrom,
        "sendmsg" => libc::SYS_sendmsg,
        "recvmsg" => libc::SYS_recvmsg,
        "sendmmsg" => libc::SYS_sendmmsg,
        "shutdown" => libc::SYS_shutdown,
        "getsockopt" => libc::SYS_getsockopt,
        "setsockopt" => libc::SYS_setsockopt,
        "getsockname" => libc::SYS_getsockname,
        "getpeername" => libc::SYS_getpeername,
        "bind" => libc::SYS_bind,
        "poll" => libc::SYS_poll,
        "ppoll" => libc::SYS_ppoll,
        "uname" => libc::SYS_uname,
        _ => return None,
    })
}

/// The vCPU threads' filter: the calls above, and the process ends on any other.
pub fn seccomp_vcpu() -> io::Result<()> {
    let mut rules = BTreeMap::new();
    for name in ALLOWED {
        let n = syscall_number(name).ok_or_else(|| other(format!("unknown system call {name}")))?;
        rules.insert(n, vec![]);
    }
    let mismatch = match std::env::var("HOLO_SECCOMP").as_deref() {
        Ok("log") => SeccompAction::Log,
        _ => SeccompAction::KillProcess,
    };
    let filter = SeccompFilter::new(rules, mismatch, SeccompAction::Allow, TargetArch::x86_64).map_err(other)?;
    let program: BpfProgram = filter.try_into().map_err(other)?;
    seccompiler::apply_filter(&program).map_err(other)
}
