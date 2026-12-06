//! The snapshot's state file: a flat little-endian record, versioned, written and read in the same order.

use std::io;

pub const MAGIC: &[u8; 8] = b"HOLOSNP1";

#[derive(Default)]
pub struct Writer {
    pub buf: Vec<u8>,
}

impl Writer {
    pub fn u8(&mut self, v: u8) {
        self.buf.push(v);
    }
    pub fn bool(&mut self, v: bool) {
        self.buf.push(v as u8);
    }
    pub fn u16(&mut self, v: u16) {
        self.buf.extend_from_slice(&v.to_le_bytes());
    }
    pub fn u32(&mut self, v: u32) {
        self.buf.extend_from_slice(&v.to_le_bytes());
    }
    pub fn u64(&mut self, v: u64) {
        self.buf.extend_from_slice(&v.to_le_bytes());
    }
    pub fn bytes(&mut self, v: &[u8]) {
        self.u32(v.len() as u32);
        self.buf.extend_from_slice(v);
    }
}

pub struct Reader<'a> {
    buf: &'a [u8],
    at: usize,
}

fn short() -> io::Error {
    io::Error::new(io::ErrorKind::UnexpectedEof, "snapshot state is truncated")
}

impl<'a> Reader<'a> {
    pub fn new(buf: &'a [u8]) -> Reader<'a> {
        Reader { buf, at: 0 }
    }
    fn take(&mut self, n: usize) -> io::Result<&'a [u8]> {
        let s = self.buf.get(self.at..self.at + n).ok_or_else(short)?;
        self.at += n;
        Ok(s)
    }
    pub fn u8(&mut self) -> io::Result<u8> {
        Ok(self.take(1)?[0])
    }
    pub fn bool(&mut self) -> io::Result<bool> {
        Ok(self.u8()? != 0)
    }
    pub fn u16(&mut self) -> io::Result<u16> {
        Ok(u16::from_le_bytes(self.take(2)?.try_into().map_err(|_| short())?))
    }
    pub fn u32(&mut self) -> io::Result<u32> {
        Ok(u32::from_le_bytes(self.take(4)?.try_into().map_err(|_| short())?))
    }
    pub fn u64(&mut self) -> io::Result<u64> {
        Ok(u64::from_le_bytes(self.take(8)?.try_into().map_err(|_| short())?))
    }
    pub fn bytes(&mut self) -> io::Result<Vec<u8>> {
        let n = self.u32()? as usize;
        Ok(self.take(n)?.to_vec())
    }
}

/// The bytes of a plain-data KVM structure, for the state file.
///
/// Only used with kvm-bindings' `#[repr(C)]` structures of integers and arrays of integers (registers, segment
/// descriptors, the LAPIC page, the IRQ chip, the PIT, the clock), for which every byte pattern is a valid value.
pub fn pod_bytes<T: Copy>(v: &T) -> Vec<u8> {
    let n = std::mem::size_of::<T>();
    let mut out = vec![0u8; n];
    // SAFETY: T is Copy plain data (see above); we copy exactly size_of::<T>() bytes out of a valid &T.
    unsafe { std::ptr::copy_nonoverlapping(v as *const T as *const u8, out.as_mut_ptr(), n) };
    out
}

/// The inverse of `pod_bytes`: refused unless the length is exactly the structure's.
pub fn pod_from<T: Copy>(b: &[u8]) -> io::Result<T> {
    let n = std::mem::size_of::<T>();
    if b.len() != n {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "snapshot structure size"));
    }
    let mut v = std::mem::MaybeUninit::<T>::uninit();
    // SAFETY: T is plain data valid for any bytes (see `pod_bytes`); all size_of::<T>() bytes are written before
    // the value is read.
    unsafe {
        std::ptr::copy_nonoverlapping(b.as_ptr(), v.as_mut_ptr() as *mut u8, n);
        Ok(v.assume_init())
    }
}
