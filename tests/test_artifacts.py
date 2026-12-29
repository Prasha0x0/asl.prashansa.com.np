import hashlib
import json
from pathlib import Path

import numpy as np
import onnx
import pytest

from asl.export import CLASSIFIERS, session

ROOT = Path(__file__).resolve().parents[1]
PARITY = json.loads((ROOT / "results/parity.json").read_text())


@pytest.mark.parametrize("name", [*CLASSIFIERS, "hand-detector"])
def test_export(name):
    path = ROOT / "models" / (name + ".onnx")
    info = PARITY[name]
    assert info["pictures"] == info["same_argmax"] >= 40
    assert path.stat().st_size == info["bytes"] < 25 * 1024**2
    assert hashlib.sha256(path.read_bytes()).hexdigest() == info["sha256"]
    graph = onnx.load(path)
    onnx.checker.check_model(graph)
    assert not graph.metadata_props
    runtime = session(path)
    (port,) = runtime.get_inputs()
    (result,) = runtime.run(None, {port.name: np.zeros(port.shape, np.float32)})
    assert np.isfinite(result).all()
    assert result.shape == ((1, 5, 8400) if name == "hand-detector" else (1, 36))


def test_aggregate_counts():
    rows = json.loads((ROOT / "results/own-crops.json").read_text())
    for row in rows.values():
        assert sum(row["actual"].values()) == row["n"] == 51
        assert row["top1"] + sum(row["errors"].values()) == 51
        assert row["top1"] <= row["top3"] <= 51
        assert row["wrong_digit"] == sum(
            n for k, n in row["errors"].items() if k[-1].isdigit()
        )


def test_held_hand_accounting():
    summary = json.loads((ROOT / "results/held-hands.json").read_text())
    counts = json.loads((ROOT / "results/public-data.json").read_text())[
        "images_per_hand"
    ]
    rows = [
        json.loads((ROOT / f"results/hand-{i}.json").read_text()) for i in range(1, 6)
    ]
    for i, row in enumerate(rows, 1):
        assert row["held_hand"] == i and row["test"] == counts[f"hand{i}"]
        assert row["train"] + row["validation"] + row["test"] == 2515
        assert row["epochs"] == len(row["validation_correct"]) == 10
    assert sum(row["test"] for row in rows) == summary["total"] == 2515
    assert sum(row["correct"] for row in rows) == summary["correct"]
    scores = [100 * row["correct"] / row["test"] for row in rows]
    assert summary["hand_pct"] == pytest.approx(scores)
    assert summary["mean_hand_pct"] == pytest.approx(sum(scores) / 5)
    assert summary["pooled_pct"] == pytest.approx(
        100 * summary["correct"] / summary["total"]
    )
