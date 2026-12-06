//! The host's side of the guest agent: commands in, their output and exit status out, over vsock.
//!
//! This replaces the tab machine's /workspace/.hs-tasks runner (shell/machine-tasks.mjs): no polling, no files, and
//! the answer is the command's own stdout, stderr and exit code.

use crate::proto;
use crate::{GuestPort, GuestSender};
use std::collections::HashMap;
use std::io;
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Output {
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
    /// The exit status; 128 + n when ended by signal n. None if the agent was lost before it ended.
    pub exit: Option<i32>,
}

#[derive(Default)]
struct Call {
    out: Output,
    done: bool,
}

#[derive(Default)]
struct Inner {
    sender: Option<Arc<dyn GuestSender>>,
    buf: Vec<u8>,
    calls: HashMap<u32, Call>,
    next: u32,
    connected_at: Option<Instant>,
    connections: u64,
}

#[derive(Default)]
pub struct Agent {
    inner: Mutex<Inner>,
    cv: Condvar,
    /// Frames to send whenever the agent connects (the clock and the shared folder, after a wake).
    on_connect: Mutex<Vec<Vec<u8>>>,
}

fn lost() -> io::Error {
    io::Error::new(io::ErrorKind::NotConnected, "the guest agent is not connected")
}

impl Agent {
    pub fn new() -> Arc<Agent> {
        Arc::new(Agent::default())
    }

    /// The port the vsock device gives a new connection on AGENT_PORT.
    pub fn port(self: &Arc<Agent>, sender: Box<dyn GuestSender>) -> Box<dyn GuestPort> {
        let sender: Arc<dyn GuestSender> = Arc::from(sender);
        if let Ok(mut i) = self.inner.lock() {
            i.sender = Some(sender.clone());
            i.buf.clear();
        }
        Box::new(Port { agent: self.clone(), sender })
    }

    /// Sent on every connection from now on, until cleared.
    pub fn set_on_connect(&self, frames: Vec<Vec<u8>>) {
        if let Ok(mut f) = self.on_connect.lock() {
            *f = frames;
        }
    }

    /// Waits for the agent to say hello; gives when it did.
    pub fn wait_ready(&self, timeout: Duration) -> io::Result<Instant> {
        let until = Instant::now() + timeout;
        let mut i = self.inner.lock().map_err(|_| io::Error::other("agent lock"))?;
        loop {
            if let Some(t) = i.connected_at {
                return Ok(t);
            }
            let now = Instant::now();
            if now >= until {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "the guest agent did not connect"));
            }
            i = self.cv.wait_timeout(i, until - now).map_err(|_| io::Error::other("agent lock"))?.0;
        }
    }

    pub fn connections(&self) -> u64 {
        self.inner.lock().map(|i| i.connections).unwrap_or(0)
    }

    /// Forgets the connection (the machine went to sleep or stopped).
    pub fn disconnect(&self) {
        if let Ok(mut i) = self.inner.lock() {
            i.sender = None;
            i.connected_at = None;
            for c in i.calls.values_mut() {
                c.done = true;
            }
        }
        self.cv.notify_all();
    }

    fn send(&self, frame: &[u8]) -> io::Result<()> {
        let s = self.inner.lock().map_err(|_| io::Error::other("agent lock"))?.sender.clone().ok_or_else(lost)?;
        s.send(frame)
    }

    /// Runs `command` with bash in `cwd` and waits for it to end, at most `timeout` (then its process group is
    /// ended, as Ctrl-C would, and what it printed is given with exit 130).
    pub fn run(&self, command: &str, cwd: &str, timeout: Duration) -> io::Result<Output> {
        self.wait_ready(timeout)?;
        let id = {
            let mut i = self.inner.lock().map_err(|_| io::Error::other("agent lock"))?;
            i.next = i.next.wrapping_add(1).max(1);
            let id = i.next;
            i.calls.insert(id, Call::default());
            id
        };
        let mut payload = cwd.as_bytes().to_vec();
        payload.push(0);
        payload.extend_from_slice(command.as_bytes());
        if let Err(e) = self.send(&proto::frame(proto::RUN, id, &payload)) {
            if let Ok(mut i) = self.inner.lock() {
                i.calls.remove(&id);
            }
            return Err(e);
        }
        let until = Instant::now() + timeout;
        let mut killed = false;
        let mut i = self.inner.lock().map_err(|_| io::Error::other("agent lock"))?;
        loop {
            if i.calls.get(&id).map(|c| c.done).unwrap_or(true) {
                let c = i.calls.remove(&id).unwrap_or_default();
                if c.out.exit.is_none() && !killed {
                    return Err(lost());
                }
                return Ok(c.out);
            }
            let now = Instant::now();
            if now >= until && !killed {
                drop(i);
                let _ = self.send(&proto::frame(proto::KILL, id, &[]));
                killed = true;
                i = self.inner.lock().map_err(|_| io::Error::other("agent lock"))?;
                continue;
            }
            let wait = if killed { Duration::from_secs(5) } else { until - now };
            let (g, t) = self.cv.wait_timeout(i, wait).map_err(|_| io::Error::other("agent lock"))?;
            i = g;
            if killed && t.timed_out() {
                let c = i.calls.remove(&id).unwrap_or_default();
                return Ok(Output { exit: Some(130), ..c.out });
            }
        }
    }

    pub fn ping(&self, timeout: Duration) -> io::Result<Duration> {
        let t = Instant::now();
        let out = self.run("", "/", timeout)?;
        match out.exit {
            Some(_) => Ok(t.elapsed()),
            None => Err(lost()),
        }
    }

    fn take(&self, data: &[u8]) {
        let mut connected = false;
        {
            let Ok(mut i) = self.inner.lock() else { return };
            i.buf.extend_from_slice(data);
            let mut buf = std::mem::take(&mut i.buf);
            let frames = proto::frames(&mut buf);
            i.buf = buf;
            let Ok(frames) = frames else {
                i.buf.clear();
                return;
            };
            for (kind, id, payload) in frames {
                match kind {
                    proto::HELLO => {
                        i.connected_at = Some(Instant::now());
                        i.connections += 1;
                        connected = true;
                    }
                    proto::STDOUT => {
                        if let Some(c) = i.calls.get_mut(&id) {
                            c.out.stdout.extend_from_slice(&payload);
                        }
                    }
                    proto::STDERR | proto::FAILED => {
                        if let Some(c) = i.calls.get_mut(&id) {
                            c.out.stderr.extend_from_slice(&payload);
                        }
                    }
                    proto::EXIT => {
                        if let Some(c) = i.calls.get_mut(&id) {
                            c.out.exit = Some(i32::from_le_bytes(payload.get(..4).and_then(|b| b.try_into().ok()).unwrap_or([0xff; 4])));
                            c.done = true;
                        }
                    }
                    _ => {}
                }
            }
        }
        self.cv.notify_all();
        if connected {
            // Sent from another thread: this one holds the vsock device.
            let frames = self.on_connect.lock().map(|f| f.clone()).unwrap_or_default();
            let sender = self.inner.lock().ok().and_then(|i| i.sender.clone());
            if let (false, Some(s)) = (frames.is_empty(), sender) {
                std::thread::spawn(move || {
                    for f in frames {
                        let _ = s.send(&f);
                    }
                });
            }
        }
    }
}

struct Port {
    agent: Arc<Agent>,
    sender: Arc<dyn GuestSender>,
}

impl GuestPort for Port {
    fn data(&mut self, data: &[u8]) {
        self.agent.take(data);
    }
    fn closed(&mut self) {
        let mine = self.agent.inner.lock().ok().and_then(|i| i.sender.clone()).map(|s| Arc::ptr_eq(&s, &self.sender)).unwrap_or(false);
        if mine {
            self.agent.disconnect();
        }
    }
}
