"""Export fixed batch-one ONNX models and compare them with CPU PyTorch."""

import argparse
import hashlib
import json
import tempfile
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
from PIL import Image
from onnxconverter_common.float16 import convert_float_to_float16

from .data import Letters, preprocessing
from .models import MyArch, ResNet18

CLASSIFIERS = ("MyArch", "MyArch_finetuned", "MyArch_v2", "ResNet18_v2")


def classifier(name, weights):
    model, size = (ResNet18(), 224) if name.startswith("ResNet") else (MyArch(), 128)
    model.load_state_dict(
        torch.load(weights / (name + ".pth"), map_location="cpu", weights_only=True)
    )
    return model.eval(), size


def session(path):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])


def clean(graph):
    onnx.helper.strip_doc_string(graph)
    del graph.metadata_props[:]
    graph.graph.name = "inference"
    onnx.checker.check_model(graph)
    return graph


def parity(path, reference, inputs, detector=False):
    runtime = session(path)
    max_error = 0.0
    same = 0
    min_iou = 1.0
    with torch.inference_mode():
        for tensor in inputs:
            expected = reference(tensor).numpy()
            (actual,) = runtime.run(
                None, {runtime.get_inputs()[0].name: tensor.numpy()}
            )
            max_error = max(max_error, float(np.max(np.abs(expected - actual))))
            if detector:
                # Single-class raw output is cx, cy, width, height, probability.
                a, b = expected[0], actual[0]
                i, j = a[4].argmax(), b[4].argmax()
                same += int(i == j)
                if a[4, i] >= 0.5 or b[4, j] >= 0.5:

                    def bounds(x):
                        return np.r_[x[:2] - x[2:4] / 2, x[:2] + x[2:4] / 2]

                    x, y = bounds(a[:, i]), bounds(b[:, j])
                    area = np.maximum(
                        0, np.minimum(x[2:], y[2:]) - np.maximum(x[:2], y[:2])
                    ).prod()
                    min_iou = min(
                        min_iou,
                        float(area / (a[2:4, i].prod() + b[2:4, j].prod() - area)),
                    )
            else:
                same += int(expected.argmax() == actual.argmax())
    record = dict(
        pictures=len(inputs),
        same_argmax=same,
        max_abs_difference=max_error,
        bytes=path.stat().st_size,
        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
    )
    if detector:
        record["min_iou_best_box_above_threshold"] = min_iou
    return record


def export(weights, data, directory, result):
    samples = Letters(data).samples
    paths = [samples[i][0] for i in np.linspace(0, len(samples) - 1, 48, dtype=int)]
    report = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name in CLASSIFIERS:
            model, size = classifier(name, weights)
            prep = preprocessing(size)
            inputs = [prep(Image.open(p).convert("RGB")).unsqueeze(0) for p in paths]
            full = Path(tmp) / "full.onnx"
            torch.onnx.export(
                model,
                inputs[0],
                full,
                opset_version=17,
                input_names=["image"],
                output_names=["logits"],
            )
            graph = clean(onnx.load(full))
            if name.startswith("ResNet"):
                report[name + "_float32"] = parity(full, model, inputs)
                graph = clean(convert_float_to_float16(graph, keep_io_types=True))
            out = directory / (name + ".onnx")
            onnx.save(graph, out)
            report[name] = parity(out, model, inputs)
        from ultralytics import YOLO

        detector = (
            YOLO(weights / "best.pt").model.cpu().float().eval().fuse(verbose=False)
        )
        head = detector.model[-1]
        head.export, head.format, head.dynamic = True, "onnx", False
        inputs = [
            torch.from_numpy(
                np.asarray(Image.open(p).convert("RGB").resize((640, 640))).copy()
            )
            .permute(2, 0, 1)
            .unsqueeze(0)
            .float()
            / 255
            for p in paths
        ]
        out = directory / "hand-detector.onnx"
        with torch.inference_mode():
            detector(inputs[0])
            torch.onnx.export(
                detector,
                inputs[0],
                out,
                opset_version=17,
                input_names=["image"],
                output_names=["boxes"],
            )
        onnx.save(clean(onnx.load(out)), out)
        report["hand-detector"] = parity(out, detector, inputs, True)
    result.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("weights", "data", "directory", "result"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    export(**vars(args))
