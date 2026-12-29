from collections import deque
from pathlib import Path

import numpy as np
import pytest
import torch
from PIL import Image
from torchvision import transforms

from asl.crop import square_crop
from asl.data import preprocessing, split
from asl.evaluate import wilson
from asl.live import smoothed
from asl.models import CLASSES


@pytest.mark.parametrize(
    "box,expected",
    [
        ((10, 20, 50, 40), (6, 6, 54, 54)),
        ((-2, 1, 19, 21), (0, 0, 21, 23)),
        ((85, 78, 97, 88), (83, 75, 98, 90)),
    ],
)
def test_crop_pixels_and_coordinates(box, expected):
    frame = np.arange(90 * 100 * 3, dtype=np.uint8).reshape(90, 100, 3)
    cropped, coords = square_crop(frame, *box)
    assert coords == expected
    x, y, r, b = expected
    np.testing.assert_array_equal(cropped, frame[y:b, x:r])


@pytest.mark.parametrize("size", [128, 224])
def test_preprocessing_matches_live_script(size):
    bgr = np.random.default_rng(3).integers(0, 256, (47, 63, 3), dtype=np.uint8)
    rgb = np.ascontiguousarray(bgr[:, :, ::-1])
    reference = transforms.Compose(
        [
            transforms.ToPILImage(),
            transforms.Resize((size, size)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    torch.testing.assert_close(
        preprocessing(size)(Image.fromarray(rgb)), reference(rgb), rtol=0, atol=0
    )


def test_smoothing():
    history = deque(maxlen=8)
    assert smoothed(np.zeros(36), history) == "?"
    confident = np.zeros(36)
    confident[10] = 20
    for _ in range(8):
        shown = smoothed(confident, history)
    assert shown == "A" and len(history) == 8


def test_interval_and_order():
    assert wilson(51, 51) == pytest.approx([0.9299533801, 1.0])
    assert "".join(CLASSES) == "0123456789abcdefghijklmnopqrstuvwxyz"


def test_group_split():
    class Corpus:
        samples = [
            (f"{label}/hand{h}_{i}.jpeg", label)
            for label in range(36)
            for h in range(1, 6)
            for i in range(5)
        ]
        targets = [label for _, label in samples]

        def __len__(self):
            return len(self.targets)

    corpus = Corpus()
    for h in range(1, 6):
        tr, va, te = split(corpus, h)
        assert set(te) == {
            i
            for i, (p, _) in enumerate(corpus.samples)
            if Path(p).name.startswith(f"hand{h}_")
        }
        assert (
            len(set(tr) | set(va) | set(te))
            == len(tr) + len(va) + len(te)
            == len(corpus)
        )
