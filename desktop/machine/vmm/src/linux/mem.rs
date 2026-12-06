//! The guest's memory: one mapping, addressed from guest physical 0.
//!
//! All raw-pointer access to guest memory is in this file. Every access is bounds-checked against the mapping's
//! length before the pointer is touched, and nothing here hands out a Rust reference into guest memory: the guest
//! (another CPU) may change it at any time, so bytes are copied in and out, or passed to the kernel as a pointer.

use std::fs::File;
use std::io;
use std::os::fd::AsRawFd;

pub struct GuestMem {
    ptr: *mut u8,
    len: usize,
}

// SAFETY: the mapping lives as long as GuestMem and is only accessed through bounds-checked copies; concurrent
// access by vCPUs is what guest memory is, and no Rust reference into it is ever made.
unsafe impl Send for GuestMem {}
unsafe impl Sync for GuestMem {}

#[derive(Debug)]
pub struct OutOfRange;

impl From<OutOfRange> for io::Error {
    fn from(_: OutOfRange) -> io::Error {
        io::Error::new(io::ErrorKind::InvalidInput, "guest address out of range")
    }
}

impl GuestMem {
    /// Fresh, zeroed, private anonymous memory. Pages cost nothing until touched.
    pub fn anonymous(len: usize) -> io::Result<GuestMem> {
        // SAFETY: a new anonymous mapping; the result is checked.
        let ptr = unsafe {
            libc::mmap(
                std::ptr::null_mut(),
                len,
                libc::PROT_READ | libc::PROT_WRITE,
                libc::MAP_PRIVATE | libc::MAP_ANONYMOUS | libc::MAP_NORESERVE,
                -1,
                0,
            )
        };
        if ptr == libc::MAP_FAILED {
            return Err(io::Error::last_os_error());
        }
        Ok(GuestMem { ptr: ptr as *mut u8, len })
    }

    /// The memory of a snapshot, mapped copy-on-write from its file: a wake reads only the pages the guest touches,
    /// as it touches them, and never writes the file.
    pub fn from_snapshot(file: &File, len: usize) -> io::Result<GuestMem> {
        // SAFETY: a new private file mapping; the result is checked. The file is not truncated while mapped
        // (the snapshot is rewritten in place only, and only with pages this mapping no longer shares).
        let ptr = unsafe {
            libc::mmap(
                std::ptr::null_mut(),
                len,
                libc::PROT_READ | libc::PROT_WRITE,
                libc::MAP_PRIVATE | libc::MAP_NORESERVE,
                file.as_raw_fd(),
                0,
            )
        };
        if ptr == libc::MAP_FAILED {
            return Err(io::Error::last_os_error());
        }
        Ok(GuestMem { ptr: ptr as *mut u8, len })
    }

    pub fn len(&self) -> usize {
        self.len
    }

    /// The host address of the mapping, for KVM_SET_USER_MEMORY_REGION only.
    pub fn host_address(&self) -> u64 {
        self.ptr as u64
    }

    fn check(&self, addr: u64, n: usize) -> Result<usize, OutOfRange> {
        let a = usize::try_from(addr).map_err(|_| OutOfRange)?;
        match a.checked_add(n) {
            Some(end) if end <= self.len => Ok(a),
            _ => Err(OutOfRange),
        }
    }

    pub fn read(&self, addr: u64, buf: &mut [u8]) -> Result<(), OutOfRange> {
        let a = self.check(addr, buf.len())?;
        // SAFETY: [a, a + len) is inside the mapping (checked above); buf is a distinct host buffer.
        unsafe { std::ptr::copy_nonoverlapping(self.ptr.add(a), buf.as_mut_ptr(), buf.len()) };
        Ok(())
    }

    pub fn write(&self, addr: u64, buf: &[u8]) -> Result<(), OutOfRange> {
        let a = self.check(addr, buf.len())?;
        // SAFETY: as in `read`, the other way.
        unsafe { std::ptr::copy_nonoverlapping(buf.as_ptr(), self.ptr.add(a), buf.len()) };
        Ok(())
    }

    pub fn read_u16(&self, addr: u64) -> Result<u16, OutOfRange> {
        let mut b = [0u8; 2];
        self.read(addr, &mut b)?;
        Ok(u16::from_le_bytes(b))
    }

    pub fn read_u32(&self, addr: u64) -> Result<u32, OutOfRange> {
        let mut b = [0u8; 4];
        self.read(addr, &mut b)?;
        Ok(u32::from_le_bytes(b))
    }

    pub fn read_u64(&self, addr: u64) -> Result<u64, OutOfRange> {
        let mut b = [0u8; 8];
        self.read(addr, &mut b)?;
        Ok(u64::from_le_bytes(b))
    }

    pub fn write_u16(&self, addr: u64, v: u16) -> Result<(), OutOfRange> {
        self.write(addr, &v.to_le_bytes())
    }

    pub fn write_u32(&self, addr: u64, v: u32) -> Result<(), OutOfRange> {
        self.write(addr, &v.to_le_bytes())
    }

    /// Reads `n` bytes of a file at `offset` straight into guest memory at `addr` (a disk read).
    pub fn pread_into(&self, file: &File, addr: u64, n: usize, offset: u64) -> io::Result<usize> {
        let a = self.check(addr, n)?;
        // SAFETY: the kernel writes at most n bytes at [a, a + n), inside the mapping (checked).
        let r = unsafe { libc::pread64(file.as_raw_fd(), self.ptr.add(a) as *mut libc::c_void, n, offset as i64) };
        if r < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(r as usize)
    }

    /// Writes `n` bytes of guest memory at `addr` to a file at `offset` (a disk write).
    pub fn pwrite_from(&self, file: &File, addr: u64, n: usize, offset: u64) -> io::Result<usize> {
        let a = self.check(addr, n)?;
        // SAFETY: the kernel reads at most n bytes at [a, a + n), inside the mapping (checked).
        let r = unsafe { libc::pwrite64(file.as_raw_fd(), self.ptr.add(a) as *const libc::c_void, n, offset as i64) };
        if r < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(r as usize)
    }

    /// The pages this mapping holds privately (written since it was made: by the guest or by a device), each as a
    /// page index. These, and only these, differ from what the mapping was made from, so they are what a sleep
    /// must write. Read from /proc/self/pagemap: present (bit 63) and not file-backed or shared (bit 61).
    pub fn private_pages(&self) -> io::Result<Vec<u64>> {
        use std::io::{Read, Seek, SeekFrom};
        const PAGE: usize = 4096;
        let mut pagemap = File::open("/proc/self/pagemap")?;
        let first = (self.ptr as usize / PAGE) as u64;
        let pages = self.len / PAGE;
        pagemap.seek(SeekFrom::Start(first * 8))?;
        let mut out = Vec::new();
        let mut buf = vec![0u8; 8 * 65536];
        let mut done = 0usize;
        while done < pages {
            let n = (pages - done).min(65536);
            pagemap.read_exact(&mut buf[..n * 8])?;
            for i in 0..n {
                let e = u64::from_le_bytes(buf[i * 8..i * 8 + 8].try_into().unwrap_or([0; 8]));
                if e & (1 << 63) != 0 && e & (1 << 61) == 0 {
                    out.push((done + i) as u64);
                }
            }
            done += n;
        }
        Ok(out)
    }

    /// Writes the given pages to `file` at the same offsets (a sparse image of guest memory).
    pub fn write_pages(&self, file: &File, pages: &[u64]) -> io::Result<()> {
        const PAGE: u64 = 4096;
        // Runs of adjacent pages go in one write.
        let mut i = 0;
        while i < pages.len() {
            let mut j = i + 1;
            while j < pages.len() && pages[j] == pages[j - 1] + 1 && j - i < 4096 {
                j += 1;
            }
            let addr = pages[i] * PAGE;
            let n = ((j - i) as u64 * PAGE) as usize;
            let mut off = 0;
            while off < n {
                let w = self.pwrite_from(file, addr + off as u64, n - off, addr + off as u64)?;
                if w == 0 {
                    return Err(io::Error::new(io::ErrorKind::WriteZero, "snapshot write"));
                }
                off += w;
            }
            i = j;
        }
        Ok(())
    }
}

impl Drop for GuestMem {
    fn drop(&mut self) {
        // SAFETY: unmaps exactly the mapping made in the constructor; no reference into it outlives self.
        unsafe { libc::munmap(self.ptr as *mut libc::c_void, self.len) };
    }
}
