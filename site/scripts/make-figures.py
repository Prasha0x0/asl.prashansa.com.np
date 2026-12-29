"""Make the five-hand strip and four enlarged feature maps used in the paper."""
import argparse
import json
from pathlib import Path
from PIL import Image

site = Path(__file__).resolve().parents[1]
assets = site / "src/scene/assets"
out = site / "public/figures"
parser = argparse.ArgumentParser()
parser.add_argument("kaggle", type=Path)
args = parser.parse_args()
out.mkdir(exist_ok=True)
for hand in range(1, 6):
    paths = sorted((args.kaggle / "l").glob(f"hand{hand}_l_*_seg_1_cropped.jpeg"))
    path = next((p for p in paths if "_dif_" in p.name), paths[0])
    with Image.open(path) as image:
        image.convert("RGB").resize((256,256),Image.Resampling.LANCZOS).save(out / f"hand-{hand}.webp",quality=86)
for number, block in enumerate(json.loads((assets / "film.json").read_text())["blocks"],1):
    index = block["ranked"][0]
    size = block["side"]
    x, y = index % 8 * size, index // 8 * size
    with Image.open(assets / f"block-{number}.png") as image:
        image.crop((x,y,x+size,y+size)).save(out / f"response-{number}.png")

# Transparent colour plates fill the interstices between particles during a held pose.
import numpy as np
for letter in "asl":
    rgb = Image.open(args.kaggle / letter / f"hand2_{letter}_dif_seg_1_cropped.jpeg").convert("RGB")
    rgba = rgb.convert("RGBA")
    rgba.putalpha(Image.fromarray(np.clip((np.asarray(rgb).max(2).astype(float)-20)*16,0,255).astype("uint8")))
    rgba.resize((256,256), Image.Resampling.LANCZOS).save(assets / f"surface-{letter}.webp", lossless=True)
