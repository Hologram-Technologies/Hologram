//! The shared folder from the host's side: list, read, write, remove, as the tab machine's `shared` does
//! (shell/machine-app.mjs). Paths are relative to the folder; `..`, absolute paths and symbolic links are refused,
//! so a page reaches nothing outside it.

use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

pub struct Folder {
    root: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub name: String,
    pub dir: bool,
    pub bytes: u64,
}

fn refused(path: &str) -> io::Error {
    io::Error::new(io::ErrorKind::PermissionDenied, format!("machine.files: {path} is outside the shared folder"))
}

impl Folder {
    pub fn new(root: PathBuf) -> Folder {
        Folder { root }
    }

    /// The host path for `path`, every existing component of which is a real directory or file, never a link.
    fn resolve(&self, path: &str) -> io::Result<PathBuf> {
        let mut out = self.root.clone();
        for c in Path::new(path.trim_start_matches('/')).components() {
            match c {
                Component::Normal(n) => {
                    out.push(n);
                    if let Ok(m) = fs::symlink_metadata(&out) {
                        if m.file_type().is_symlink() {
                            return Err(refused(path));
                        }
                    }
                }
                Component::CurDir => {}
                _ => return Err(refused(path)),
            }
        }
        Ok(out)
    }

    pub fn list(&self, path: &str) -> io::Result<Vec<Entry>> {
        let mut out = Vec::new();
        for e in fs::read_dir(self.resolve(path)?)? {
            let e = e?;
            let m = e.metadata()?;
            out.push(Entry { name: e.file_name().to_string_lossy().into_owned(), dir: m.is_dir(), bytes: m.len() });
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    pub fn read(&self, path: &str) -> io::Result<Vec<u8>> {
        fs::read(self.resolve(path)?)
    }

    pub fn write(&self, path: &str, bytes: &[u8]) -> io::Result<()> {
        let p = self.resolve(path)?;
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(p, bytes)
    }

    pub fn remove(&self, path: &str) -> io::Result<()> {
        let p = self.resolve(path)?;
        if p == self.root {
            return Err(refused(path));
        }
        if fs::symlink_metadata(&p)?.is_dir() {
            fs::remove_dir_all(p)
        } else {
            fs::remove_file(p)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn confined() {
        let dir = std::env::temp_dir().join(format!("holo-files-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let f = Folder::new(dir.clone());
        f.write("a/b.txt", b"hi").unwrap();
        assert_eq!(f.read("/a/b.txt").unwrap(), b"hi");
        assert_eq!(f.list("a").unwrap()[0].name, "b.txt");
        assert!(f.read("../etc/passwd").is_err());
        assert!(f.read("a/../../x").is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink("/etc", dir.join("link")).unwrap();
            assert!(f.read("link/passwd").is_err());
        }
        f.remove("a").unwrap();
        assert!(f.remove("").is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}
