# One line per member of a root tarball: its name, type, mode, owner, size, modification time, link target, the
# SHA-256 of its bytes and its pax headers. Two roots that should be the same bytes are compared by diffing these.
#   python3 -I machine/debian/tar-manifest.py <root.tar>
import hashlib, sys, tarfile
with tarfile.open(sys.argv[1]) as t:
    for m in t:
        h = hashlib.sha256(t.extractfile(m).read()).hexdigest()[:16] if m.isfile() else "-"
        pax = ",".join(f"{k}={v}" for k, v in sorted(m.pax_headers.items()) if k != "path")
        print(m.name, m.type.decode(), oct(m.mode), m.uid, m.gid, m.size, m.mtime, m.linkname or "-", h, pax or "-")
