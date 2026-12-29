"""Prepare the approved gallery and expose the four real ReLU tensors for inspection."""
import argparse
import json
import string
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

SITE = Path(__file__).resolve().parents[2]
OUT = SITE / "public/lab"
LABELS = string.digits + string.ascii_uppercase
OUTPUTS = [f"/block{i}/block{i}.2/Relu_output_0" for i in range(1, 5)]
APPROVED = "A20 B20 D20 I19 I20 J19 J20 M19 Q19 Q20 R19 R20 S19 T20 U20 Y19 Y20 Z20".split()


def expose_layers(source, target):
    import onnx
    graph = onnx.load(source)
    for i, name in enumerate(OUTPUTS):
        side = 128 >> i
        graph.graph.output.append(onnx.helper.make_tensor_value_info(
            name, onnx.TensorProto.FLOAT, [1, 16 << i, side, side]))
    onnx.checker.check_model(graph)
    onnx.save(graph, target)


def gallery(data, model):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    session = ort.InferenceSession(str(model), opts, providers=["CPUExecutionProvider"])
    poses = json.loads((OUT / "poses.json").read_text())
    examples = [(key[0], data / "public-crops" / f"{key[0]}photo_{key[1:]}.png", "own") for key in APPROVED]
    for letter in "0256abcdefghijklmnopqrstuvwxyz":
        folder = data / "kaggle" / letter
        pose = poses.get(letter)
        file = folder / pose["file"] if pose else sorted(folder.glob("*.jpeg"))[0]
        examples.append((letter.upper(), file, "kaggle"))
    rows = []
    directory = OUT / "samples"
    directory.mkdir(parents=True, exist_ok=True)
    for i, (label, file, source) in enumerate(examples):
        stem = f"{source}-{label.lower()}-{i+1}"
        im = Image.open(file).convert("RGB")
        im.info.clear()
        im.save(directory / (stem + ".png"))
        crop = im.resize((128, 128), Image.Resampling.BILINEAR)
        crop.save(directory / (stem + "-input.png"))
        x = np.asarray(crop, dtype=np.float32) / 255
        x = (x - np.float32([.485, .456, .406])) / np.float32([.229, .224, .225])
        logits, *maps = session.run(["logits", *OUTPUTS], {"image":x.transpose(2,0,1)[None]})
        p = np.exp(logits[0] - logits.max())
        p /= p.sum()
        strip = Image.new("L", (256, 64))
        channels = []
        for j, layer in enumerate(maps):
            index = int(layer[0].mean(axis=(1,2)).argmax())
            values = layer[0,index]
            tile = Image.fromarray(np.uint8(np.rint(255 * values / max(float(values.max()), 1e-12))))
            strip.paste(tile.resize((64,64), Image.Resampling.NEAREST), (64*j, 0))
            channels.append(index)
        strip.save(directory / (stem + "-maps.png"))
        rows.append(dict(stem=stem, label=label, source=source, channels=channels,
                         top=[[LABELS[k],round(float(p[k]),8)] for k in np.argsort(-p)[:5]]))
    (OUT / "gallery.json").write_text(json.dumps(rows, indent=1)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    args = parser.parse_args()
    target = OUT / "reader.onnx"
    expose_layers(SITE.parent / "models/MyArch_finetuned.onnx", target)
    gallery(args.data, target)
