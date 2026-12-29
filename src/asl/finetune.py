"""Common CPU fine-tuning loop and annotated hand crops."""

import argparse
import copy
from pathlib import Path

import cv2
import torch
from torch.utils.data import DataLoader, Dataset

from .crop import square_crop
from .models import CLASSES


def arguments(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument(
        "annotations", type=Path, help="YOLO images and labels directories"
    )
    parser.add_argument("letters", type=Path, help="Public class directories")
    parser.add_argument("initial", help="Starting weights")
    parser.add_argument("output", type=Path)
    return parser.parse_args()


def annotated(root, split):
    examples = []
    for image in sorted((root / "images" / split).glob("*.jpg")):
        label = root / "labels" / split / (image.stem + ".txt")
        if not label.exists():
            continue
        rows = label.read_text().splitlines()
        if not rows or not rows[0].strip():
            continue
        frame = cv2.cvtColor(cv2.imread(str(image)), cv2.COLOR_BGR2RGB)
        h, w = frame.shape[:2]
        _, cx, cy, bw, bh = map(float, rows[0].split())
        box = (
            (cx - bw / 2) * w,
            (cy - bh / 2) * h,
            (cx + bw / 2) * w,
            (cy + bh / 2) * h,
        )
        crop, _ = square_crop(frame, *box)
        examples.append((crop, CLASSES.index(image.name[0].lower()), frame, box))
    return examples


class Crops(Dataset):
    def __init__(self, records, transform):
        self.samples = [(crop, label) for crop, label, _, _ in records]
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        crop, label = self.samples[index]
        return self.transform(crop), label


def fit(model, training, validation, test, epochs, max_lr, output):
    batches = DataLoader(training, batch_size=32, shuffle=True, num_workers=4)
    validation = DataLoader(validation, batch_size=64)
    test = DataLoader(test, batch_size=64)
    optimizer = torch.optim.Adam(model.parameters(), lr=max_lr / 3)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=max_lr, epochs=epochs, steps_per_epoch=len(batches)
    )
    loss_fn = torch.nn.CrossEntropyLoss()

    @torch.inference_mode()
    def accuracy(loader):
        model.eval()
        return sum(int((model(x).argmax(1) == y).sum()) for x, y in loader) / len(
            loader.dataset
        )

    print(f"Starting test accuracy {accuracy(test):.2%}")
    best = -1
    for epoch in range(epochs):
        model.train()
        for x, y in batches:
            loss = loss_fn(model(x), y)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            scheduler.step()
        score = accuracy(validation)
        if score >= best:
            best, state = score, copy.deepcopy(model.state_dict())
        print(f"Epoch {epoch + 1}/{epochs}, validation {score:.2%}", flush=True)
    model.load_state_dict(state)
    print(
        f"Selected validation accuracy {best:.2%}, test accuracy {accuracy(test):.2%}"
    )
    torch.save(state, output)
