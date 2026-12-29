import random

import cv2
import numpy as np
from PIL import Image

from asl.crop import square_crop
from asl.finetune import annotated
from asl.finetune_composite import KaggleComposite, background_patches


def test_annotated_crop_and_compositing(tmp_path):
    # The fixture is generated noise and a white rectangle.
    image_dir = tmp_path / "images" / "train"
    label_dir = tmp_path / "labels" / "train"
    image_dir.mkdir(parents=True)
    label_dir.mkdir(parents=True)
    pixels = np.random.default_rng(10).integers(0, 255, (120, 160, 3), dtype=np.uint8)
    Image.fromarray(pixels).save(image_dir / "A1.jpg")
    (label_dir / "A1.txt").write_text("0 0.5 0.5 0.25 0.5\n")
    records = annotated(tmp_path, "train")
    crop, label, full, box = records[0]
    assert box == (60, 30, 100, 90) and label == 10
    assert np.array_equal(crop, square_crop(full, *box)[0])
    random.seed(4)
    patches = background_patches(records, 128)
    assert patches and patches[0].shape == (128, 128, 3)
    public = tmp_path / "letters" / "a"
    public.mkdir(parents=True)
    hand = np.zeros((32, 32, 3), np.uint8)
    hand[5:27, 10:22] = 255
    cv2.imwrite(str(public / "hand1_a_test.jpeg"), hand)
    composites = KaggleComposite(public.parent, patches, 128, lambda x: x)
    sample, y = composites[0]
    assert sample.shape == (128, 128, 3) and sample.dtype == np.uint8 and y == 10
