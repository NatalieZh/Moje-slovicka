#!/usr/bin/env python3
"""Resize a provided existing image into an import-ready 256x256 WebP.

Usage: python optimize_image.py input.png output.webp
Requires: pip install pillow
"""
import argparse
from pathlib import Path
from PIL import Image, ImageOps, ImageCms

MAX_UPLOAD_BYTES = 350_000
TARGET_BYTES = 50_000
SIZE = 256

def optimize(src: Path, dest: Path):
    with Image.open(src) as original:
        if getattr(original, "is_animated", False):
            raise ValueError("Animated images are not supported")
        image = ImageOps.exif_transpose(original)
        # Convert transparency to a consistent cream background rather than black.
        image = image.convert("RGBA")
        square = Image.new("RGBA", (SIZE, SIZE), (249, 247, 241, 255))
        image.thumbnail((SIZE - 16, SIZE - 16), Image.Resampling.LANCZOS)
        square.alpha_composite(image, ((SIZE-image.width)//2, (SIZE-image.height)//2))
        image = square.convert("RGB")
        dest.parent.mkdir(parents=True, exist_ok=True)
        for quality in (85, 75, 65, 55, 45, 35):
            image.save(dest, format="WEBP", quality=quality, method=6)
            if dest.stat().st_size <= TARGET_BYTES:
                break
        if dest.stat().st_size > MAX_UPLOAD_BYTES:
            raise RuntimeError("Output too large for website: %d bytes" % dest.stat().st_size)
        with Image.open(dest) as check:
            assert check.size == (SIZE, SIZE) and check.format == "WEBP"
        return dest.stat().st_size

if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path)
    args=p.parse_args()
    n=optimize(args.source,args.output)
    print(f"Created {args.output}: {SIZE}x{SIZE}, {n} bytes; target <= {TARGET_BYTES}")
