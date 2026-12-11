"""Redraws a Plymouth frame set sharp at a larger size.

The circle_hud theme (adi1090x/plymouth-themes, GPL-3.0) is 156 frames of 533 x 400 pixels: thin strokes, grey levels,
on black. Enlarged as they are they blur. This redraws each frame at K times the size from the frame itself: the
picture is carried up smoothly, and each stroke's edge is put where that smooth picture crosses half of the stroke's
own brightness, one output pixel soft. Strokes keep their place, width and grey; nothing is drawn that is not there.

  python redraw.py SOURCE OUT [--scale K] [--crop]

SOURCE is a folder of progress-N.png, or hologram-os's frames.pack (a count, each length, then the PNGs, little-endian).
--crop cuts every frame to the one box that holds all of them, so the mark stays centred and nothing black is stored.
Needs Pillow and numpy. The same sources and scale give the same pixels.
"""
import io, os, struct, sys
import numpy as np
from PIL import Image, ImageFilter


def frames_of(source):
    if os.path.isdir(source):
        n = 0
        while os.path.exists(os.path.join(source, "progress-%d.png" % n)):
            yield open(os.path.join(source, "progress-%d.png" % n), "rb").read()
            n += 1
        return
    data = open(source, "rb").read()
    count = struct.unpack("<I", data[:4])[0]
    lengths = struct.unpack("<%dI" % count, data[4:4 + 4 * count])
    at = 4 + 4 * count
    for length in lengths:
        yield data[at:at + length]
        at += length


def redraw(png, k):
    im = Image.open(io.BytesIO(png)).convert("L")
    w, h = im.size
    big = np.asarray(im.resize((w * k, h * k), Image.BICUBIC), dtype=np.float32) / 255
    # The stroke's own brightness near each pixel: the local peak of the original, carried up smoothly.
    peak = im.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    peak = np.asarray(peak.resize((w * k, h * k), Image.BICUBIC), dtype=np.float32) / 255
    rel = np.where(peak > 0.02, big / np.maximum(peak, 1e-3), 0)
    edge = np.clip((rel - 0.5) / (1.1 / k) + 0.5, 0, 1)
    return np.clip(edge * np.clip(peak, 0, 1) * 255 + 0.5, 0, 255).astype(np.uint8)


def main(argv):
    source, out = argv[1], argv[2]
    k = int(argv[argv.index("--scale") + 1]) if "--scale" in argv else 2
    done = [redraw(png, k) for png in frames_of(source)]
    if not done:
        raise SystemExit("no frames in %s" % source)
    box = (0, 0, done[0].shape[1], done[0].shape[0])
    if "--crop" in argv:
        # One box for every frame, the same margin each side of the centre, so the mark does not move.
        h, w = done[0].shape
        seen = np.maximum.reduce(done) > 0
        ys, xs = np.where(seen)
        dx = max(w // 2 - xs.min(), xs.max() + 1 - w // 2) + k
        dy = max(h // 2 - ys.min(), ys.max() + 1 - h // 2) + k
        box = (max(0, w // 2 - dx), max(0, h // 2 - dy), min(w, w // 2 + dx), min(h, h // 2 + dy))
    os.makedirs(out, exist_ok=True)
    total = 0
    for n, frame in enumerate(done):
        path = os.path.join(out, "progress-%d.png" % n)
        Image.fromarray(frame[box[1]:box[3], box[0]:box[2]]).save(path, optimize=True)
        total += os.path.getsize(path)
    print("%d frames, %d x %d, %d KiB" % (len(done), box[2] - box[0], box[3] - box[1], total // 1024))


if __name__ == "__main__":
    main(sys.argv)
