from pathlib import Path

import numpy as np
from sklearn.model_selection import train_test_split
from torchvision import datasets, transforms

from .models import CLASSES, MEAN, STD


class Letters(datasets.ImageFolder):
    def find_classes(self, directory):
        if any(not (Path(directory) / c).is_dir() for c in CLASSES):
            raise ValueError(
                "Expected one directory for each digit and lowercase letter"
            )
        return CLASSES, {c: i for i, c in enumerate(CLASSES)}


def preprocessing(size, augment=False):
    steps = [transforms.Resize((size, size))]
    if augment:
        steps.extend(
            [
                transforms.RandomRotation(10),
                transforms.RandomAffine(0, translate=(0.1, 0.1), scale=(0.9, 1.1)),
                transforms.ColorJitter(0.3, 0.3, 0.2),
                transforms.RandomApply([transforms.GaussianBlur(3)], p=0.2),
            ]
        )
    return transforms.Compose(
        [*steps, transforms.ToTensor(), transforms.Normalize(MEAN, STD)]
    )


def split(dataset, hand=None):
    indices = np.arange(len(dataset))
    labels = np.array(dataset.targets)
    if hand is None:
        pool, test = train_test_split(
            indices, test_size=0.15, stratify=labels, random_state=0
        )
    else:
        held = np.array(
            [Path(p).name.split("_")[0] == f"hand{hand}" for p, _ in dataset.samples]
        )
        pool, test = indices[~held], indices[held]
        if not len(test):
            raise ValueError("Held hand missing")
    train, val = train_test_split(
        pool, test_size=0.15 / 0.85, stratify=labels[pool], random_state=0
    )
    return train, val, test
