"""Summarize classification on labeled crops. Only aggregate counts leave memory."""

import argparse
import json
from collections import Counter
from math import sqrt
from pathlib import Path

import numpy as np
import torch
from PIL import Image

from .data import Letters, preprocessing, split
from .export import CLASSIFIERS, classifier, session
from .models import CLASSES


def wilson(correct, n):
    z = 1.959963984540054
    p = correct / n
    center = p + z * z / (2 * n)
    radius = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [
        max(0.0, (center - radius) / (1 + z * z / n)),
        min(1.0, (center + radius) / (1 + z * z / n)),
    ]


@torch.inference_mode()
def measure(items, size, predict):
    confusion = Counter()
    totals = Counter()
    prep = preprocessing(size)
    top1 = top3 = digits_wrong = 0
    for path, label in items:
        with Image.open(path) as image:
            tensor = prep(image.convert("RGB")).unsqueeze(0)
        ranks = np.argsort(-predict(tensor).reshape(-1), kind="stable")[:3]
        chosen = CLASSES[ranks[0]]
        totals[label] += 1
        top3 += int(CLASSES.index(label) in ranks)
        if chosen == label:
            top1 += 1
        else:
            confusion[f"{label} to {chosen}"] += 1
            digits_wrong += int(chosen.isdigit())
    n = len(items)
    return dict(
        n=n,
        top1=top1,
        top3=top3,
        wrong_digit=digits_wrong,
        top1_ci95=wilson(top1, n),
        top3_ci95=wilson(top3, n),
        actual=dict(sorted(totals.items())),
        errors=dict(sorted(confusion.items())),
    )


def main(args):
    crops = [(p, p.name[0].lower()) for p in sorted(args.crops.glob("*.png"))]
    if len(crops) != 51 or any(label not in CLASSES[10:] for _, label in crops):
        raise ValueError("Expected 51 labeled letter crops")
    public = Letters(args.public)
    _, _, test = split(public)
    assert len(test) == 378
    scores = {}
    for name in CLASSIFIERS:
        model, size = classifier(name, args.weights)

        def predict(tensor):
            return model(tensor).numpy()

        scores[name] = measure(crops, size, predict)
        if name == "MyArch":
            report = measure(
                [(public.samples[i][0], CLASSES[public.targets[i]]) for i in test],
                size,
                predict,
            )
            (args.output / "random-split.json").write_text(
                json.dumps(report, indent=2) + "\n"
            )
        if name.startswith("ResNet"):
            runtime = session(args.models / (name + ".onnx"))
            scores[name + "_float16"] = measure(
                crops, size, lambda t: runtime.run(None, {"image": t.numpy()})[0]
            )
    (args.output / "own-crops.json").write_text(json.dumps(scores, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("weights", "public", "crops", "models", "output"):
        parser.add_argument(key, type=Path)
    torch.set_num_threads(1)
    main(parser.parse_args())
