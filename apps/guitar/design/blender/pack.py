"""Pack Blender frames into the WebP files the app ships (run with any Python that has Pillow).

public/celluloid/pick-<kind>.webp         still badge, precached
public/celluloid/level-<kind>.webp        last frame of the spin-in, precached (reduced motion, offline fallback)
public/celluloid/spin/level-<kind>.webp   the spin-in, played once; cached by the service worker on first use
"""
import glob, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
DST = os.path.join(HERE, "..", "..", "public", "celluloid")
KINDS = ("tortoise", "cherry", "mint", "pearloid", "amber", "onyx")  # one per course level, as in picks.py


def pack(kind, fps=30, size=(320, 320), q=50):
    fs = sorted(glob.glob(os.path.join(OUT, f"level_{kind}", "f_*.png")))
    if not fs:
        print("no frames for", kind)
        return
    ims = [Image.open(f).convert("RGBA").resize(size, Image.LANCZOS) for f in fs]
    d = [int(1000 / fps)] * len(ims)
    d[-1] = 1000
    # loop=1: play once and hold on the landed pick.
    ims[0].save(os.path.join(DST, "spin", f"level-{kind}.webp"), save_all=True, append_images=ims[1:], duration=d, loop=1, quality=q, method=6)
    ims[-1].save(os.path.join(DST, f"level-{kind}.webp"), quality=86, method=6)


os.makedirs(os.path.join(DST, "spin"), exist_ok=True)
for kind in KINDS:
    pack(kind)
    still = os.path.join(OUT, f"pick_{kind}.png")
    if os.path.exists(still):
        Image.open(still).convert("RGBA").resize((240, 240), Image.LANCZOS).save(os.path.join(DST, f"pick-{kind}.webp"), quality=88)
