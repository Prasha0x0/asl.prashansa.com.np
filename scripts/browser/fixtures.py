"""Render controlled scenes from public hand cutouts for the browser comparison."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def make(root, dest):
    records = []
    for i in range(36):
        label = "0123456789abcdefghijklmnopqrstuvwxyz"[i]
        hand = i % 5 + 1
        path = sorted((root / label).glob(f"hand{hand}_*.jpeg"))[0]
        with Image.open(path) as source:
            image = source.convert("RGB")
        mask = Image.fromarray((np.asarray(image).max(2) > 30).astype("uint8") * 255)
        bounds = mask.getbbox()
        image, mask = image.crop(bounds), mask.crop(bounds)
        image.thumbnail((185, 225))
        mask = mask.resize(image.size, Image.Resampling.BILINEAR)
        for present in (True, False):
            rng = np.random.default_rng(i)
            palette = [(45, 65, 58), (180, 154, 121), (53, 52, 78)]
            bg = np.broadcast_to(palette[i % 3], (640, 640, 3)) + rng.normal(
                0, 6, (640, 640, 1)
            )
            scene = Image.fromarray(bg.clip(0, 255).astype("uint8"))
            draw = ImageDraw.Draw(scene)
            if i % 2 == 0:
                draw.ellipse((365, 75, 540, 275), fill=(195, 146, 111))
                for x in (410, 478):
                    draw.ellipse((x, 144, x + 10, 151), fill=(45, 37, 32))
                draw.arc((416, 174, 485, 239), 15, 160, fill=(88, 49, 40), width=4)
            x, y = 90 + i % 4 * 25, 200 + i % 3 * 21
            box = None
            if present:
                scene.paste(image, (x, y), mask)
                box = [x, y, x + image.width, y + image.height]
            name = f"frame-{len(records)}.png"
            scene.save(dest / name)
            records.append(
                dict(
                    file=name,
                    box=box,
                    face=i % 2 == 0,
                    calibration=i < 12,
                    background=i % 3,
                    hand=hand,
                )
            )
    (dest / "frames.json").write_text(json.dumps(records))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("public_letters", type=Path)
    p.add_argument("destination", type=Path)
    args = p.parse_args()
    make(args.public_letters, args.destination)
