"""Verify every recorded gallery result against the original and instrumented exports."""
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

site = Path(__file__).resolve().parents[2]
assets = site / "public/lab"
options = ort.SessionOptions()
options.intra_op_num_threads = 1
providers = ["CPUExecutionProvider"]
original = ort.InferenceSession(str(site.parent / "models/MyArch_finetuned.onnx"), options, providers=providers)
reader = ort.InferenceSession(str(assets / "reader.onnx"), options, providers=providers)
rows = json.loads((assets / "gallery.json").read_text())
labels = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
max_error = 0.0
for row in rows:
    path = assets / "samples" / row["stem"]
    image = Image.open(str(path)+"-input.png").convert("RGB")
    crop = np.asarray(image, np.float32) / 255
    crop = (crop - np.float32([.485,.456,.406])) / np.float32([.229,.224,.225])
    inputs = {"image":crop.transpose(2,0,1)[None]}
    baseline, = original.run(None, inputs)
    scores, *layers = reader.run(None, inputs)
    error = float(np.max(np.abs(scores-baseline)))
    max_error = max(error,max_error)
    assert error < 1e-4
    p = np.exp(scores[0]-scores.max())
    p /= p.sum()
    for k, (label, prob) in zip(np.argsort(-p)[:5],row["top"],strict=True):
        assert labels[k] == label and abs(p[k]-prob) < 1e-6
    strip = np.array(Image.open(str(path)+"-maps.png"))
    for i, layer in enumerate(layers):
        k = int(layer[0].mean(axis=(1,2)).argmax())
        assert k == row["channels"][i]
        tile = layer[0,k]
        pixels = np.uint8(np.rint(255*tile/max(float(tile.max()),1e-12)))
        expected = Image.fromarray(pixels).resize((64,64),Image.Resampling.NEAREST)
        assert np.array_equal(strip[:,64*i:64*(i+1)],np.asarray(expected))
print(f"{len(rows)} samples, {5*len(rows)} probabilities, {4*len(rows)} maps; max logit difference {max_error:g}")
