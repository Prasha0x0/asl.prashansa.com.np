"""Write a looping Chromium fake camera (Y4M) from gallery photographs only."""
import json
import sys
from pathlib import Path
import subprocess
from PIL import Image

site = Path(__file__).resolve().parents[2] / "public/lab"
rows = json.loads((site / "gallery.json").read_text())
frames = []
for label in ("L", "A"):
    row = next(r for r in rows if r["source"] == "kaggle" and r["label"] == label)
    image = Image.open(site / "samples" / (row["stem"] + ".png")).convert("RGB")
    image.thumbnail((220, 220))
    frame = Image.new("RGB", (320, 320))
    frame.paste(image, ((320-image.width)//2,(320-image.height)//2))
    frames.append(frame.tobytes())
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", "320x320", "-r", "8", "-i", "pipe:0", "-pix_fmt", "yuv420p",
                "-f", "yuv4mpegpipe", sys.argv[1]], input=b"".join(f*24 for f in frames), check=True)
