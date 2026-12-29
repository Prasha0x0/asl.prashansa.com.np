"""Bake the film from the CC0 Kaggle crops and the repository's inference graph."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from onnx import TensorProto, helper
from PIL import Image
from scipy.ndimage import distance_transform_edt

from asl.data import preprocessing
from asl.models import CLASSES

OUT = Path(__file__).with_name("assets")
COUNT = 16384
LETTERS = "asl"


def sample(surface, rng):
    rgb = np.asarray(surface)
    mask = rgb.max(axis=2) > 30
    y, x = np.nonzero(mask)
    indices = rng.choice(len(x), COUNT, replace=False)
    x, y = x[indices], y[indices]
    # An illustrated relief, measured inward from the silhouette.
    relief = distance_transform_edt(mask)[y, x]
    coords = np.column_stack(((x + .5) / surface.width, (y + .5) / surface.height))
    return coords, np.minimum(relief / 64, 1), rgb[y, x]


def partners(source, target):
    """Pair nearby quantiles along the longest shared axis in each partition."""
    result = np.empty(COUNT, dtype=int)

    def pair(a, b):
        if len(a) == 1:
            result[a] = b
            return
        axis = (np.ptp(source[a], axis=0) + np.ptp(target[b], axis=0)).argmax()
        a = a[np.argsort(source[a, axis])]
        b = b[np.argsort(target[b, axis])]
        mid = len(a) // 2
        pair(a[:mid], b[:mid])
        pair(a[mid:], b[mid:])

    pair(np.arange(COUNT), np.arange(COUNT))
    return result


def infer(image, model_path):
    graph = onnx.load(model_path)
    taps = [node.output[0] for node in graph.graph.node if node.op_type == "Relu"]
    pooled = next(node.output[0] for node in graph.graph.node if node.op_type == "Flatten")
    for name in [*taps, pooled]:
        graph.graph.output.append(helper.make_tensor_value_info(name, TensorProto.FLOAT, None))
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    session = ort.InferenceSession(graph.SerializeToString(), opts, providers=["CPUExecutionProvider"])
    logits, *maps, vector = session.run(None, {session.get_inputs()[0].name: preprocessing(128)(image)[None].numpy()})
    scores = np.exp(logits[0] - logits.max())
    probabilities = scores / scores.sum()
    assert CLASSES[probabilities.argmax()] == "l"
    blocks = []
    for block, raw in enumerate(maps, 1):
        mapsize = raw.shape[-1]
        mask = np.asarray(image.resize((mapsize, mapsize))).max(2) > 40
        planes = raw[0]
        # Prefer a channel that distinguishes the hand from the black surround.
        contrast = (planes[:, mask].mean(1) - planes[:, ~mask].mean(1)) / (planes.std((1, 2)) + 1e-6)
        ranked = np.argsort(-contrast).tolist()
        peaks = planes.max((1, 2))
        scaled = np.rint(255 * planes / np.maximum(peaks[:, None, None], 1e-6)).astype("uint8")
        atlas = np.concatenate([np.concatenate(row, axis=1) for row in scaled.reshape(-1, 8, mapsize, mapsize)], axis=0)
        Image.fromarray(atlas).save(OUT / f"block-{block}.png")
        blocks.append(dict(channels=len(planes), side=mapsize, ranked=ranked, maxima=peaks.tolist()))
    return dict(blocks=blocks, pooled=vector.flatten().tolist(), classes=CLASSES,
                probabilities=probabilities.tolist())


def export(root, model):
    rng = np.random.default_rng(401)
    sources, packed = [], []
    previous = None
    for letter in LETTERS:
        name = f"hand2_{letter}_dif_seg_1_cropped.jpeg"
        path = root / letter / name
        sources.append(dict(file=name, sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        with Image.open(path) as source:
            rgb = source.convert("RGB")
        coords, relief, colors = sample(rgb, rng)
        order = np.arange(COUNT) if previous is None else partners(previous, coords)
        previous = coords[order]
        # Six unsigned 16-bit words per point. Colours retain the source's sRGB values.
        packed.append(np.column_stack((np.rint(previous * 65535), np.rint(relief[order] * 65535), colors[order])))
    np.stack(packed).astype("<u2").tofile(OUT / "gestures.bin")
    rgb.resize((128, 128), Image.Resampling.BILINEAR).save(OUT / "input.png")
    data = infer(rgb, model)
    data.update(points=COUNT, sources=sources, model=model.name, modelSha256=hashlib.sha256(model.read_bytes()).hexdigest())
    (OUT / "film.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"{COUNT} points per pose, L probability {max(data['probabilities']):.6f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kaggle", type=Path)
    parser.add_argument("--model", type=Path, default=Path("models/MyArch_finetuned.onnx"))
    args = parser.parse_args()
    export(args.kaggle, args.model)
