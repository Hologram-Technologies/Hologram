//! The guest agent's wire format, over one vsock stream the agent opens to the host's port 1024.
//!
//! A frame is `len: u32 LE` (of what follows), `kind: u8`, `id: u32 LE`, then the payload. Shared, by path, with
//! the agent itself (desktop/machine/agent).

pub const AGENT_PORT: u32 = 1024;
pub const PROXY_PORT: u32 = 3128;

// Host to guest.
pub const RUN: u8 = 1; // payload: cwd, 0, command (bash -c)
pub const KILL: u8 = 2;
pub const SET_TIME: u8 = 3; // payload: u64 LE nanoseconds since the epoch
pub const PING: u8 = 4;
pub const REMOUNT: u8 = 5; // after a wake: the shared folder's 9p session is the old process's

// Guest to host.
pub const HELLO: u8 = 64;
pub const STDOUT: u8 = 65;
pub const STDERR: u8 = 66;
pub const EXIT: u8 = 67; // payload: i32 LE (128 + signal when killed by one)
pub const PONG: u8 = 68;
pub const FAILED: u8 = 69; // payload: why, as text

pub const MAX_FRAME: usize = 1 << 20;

pub fn frame(kind: u8, id: u32, payload: &[u8]) -> Vec<u8> {
    let mut f = Vec::with_capacity(9 + payload.len());
    f.extend_from_slice(&((5 + payload.len()) as u32).to_le_bytes());
    f.push(kind);
    f.extend_from_slice(&id.to_le_bytes());
    f.extend_from_slice(payload);
    f
}

/// Takes every whole frame off the front of `buf`: (kind, id, payload). A frame claiming more than MAX_FRAME is
/// refused by returning Err (the stream is then closed).
pub fn frames(buf: &mut Vec<u8>) -> Result<Vec<(u8, u32, Vec<u8>)>, ()> {
    let mut out = Vec::new();
    let mut at = 0;
    while buf.len() - at >= 4 {
        let len = u32::from_le_bytes([buf[at], buf[at + 1], buf[at + 2], buf[at + 3]]) as usize;
        if !(5..=MAX_FRAME).contains(&len) {
            return Err(());
        }
        if buf.len() - at - 4 < len {
            break;
        }
        let f = &buf[at + 4..at + 4 + len];
        out.push((f[0], u32::from_le_bytes([f[1], f[2], f[3], f[4]]), f[5..].to_vec()));
        at += 4 + len;
    }
    buf.drain(..at);
    Ok(out)
}
