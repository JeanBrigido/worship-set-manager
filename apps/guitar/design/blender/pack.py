"""Pack Blender frames into the WebP files the app ships (run with any Python that has Pillow)."""
import glob, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
DST = os.path.join(HERE, "..", "..", "public", "celluloid")


def pack(tag, name, fps=30, hold_ms=1500, size=(380, 380), q=56):
    fs = sorted(glob.glob(os.path.join(OUT, tag, "f_*.png")))
    ims = [Image.open(f).convert("RGBA").resize(size, Image.LANCZOS) for f in fs]
    d = [int(1000 / fps)] * len(ims)
    d[-1] = hold_ms
    ims[0].save(os.path.join(DST, name + ".webp"), save_all=True, append_images=ims[1:], duration=d, loop=0, quality=q, method=5)
    ims[-1].save(os.path.join(DST, name + "-still.webp"), quality=88)  # poster for reduced motion


os.makedirs(DST, exist_ok=True)
pack("celluloid_pick", "level-pick")
for kind in ("tortoise", "pearloid", "cherry", "mint"):
    Image.open(os.path.join(OUT, f"pick_{kind}.png")).convert("RGBA").resize((240, 240), Image.LANCZOS).save(
        os.path.join(DST, f"pick-{kind}.webp"), quality=88)
