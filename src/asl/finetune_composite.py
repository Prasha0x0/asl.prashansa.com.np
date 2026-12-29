"""Fine-tune on annotated crops and public hands composited onto training backgrounds."""

import os
import random

import cv2
import numpy as np
import torch
from torch.utils.data import ConcatDataset, Dataset
from torchvision import transforms

from .models import ARCHS, CLASSES, MEAN, STD
from .finetune import Crops, annotated, arguments, fit


def background_patches(items, size, n_per_image=6):
    """Square patches from your training photos that do not overlap the hand box."""
    patches = []
    for _, _, frame, (x1, y1, x2, y2) in items:
        h, w = frame.shape[:2]
        for _ in range(40):
            if len(patches) >= n_per_image * len(items):
                break
            s = random.randint(int(0.25 * min(h, w)), int(0.7 * min(h, w)))
            px, py = random.randint(0, w - s), random.randint(0, h - s)
            if px < x2 and px + s > x1 and py < y2 and py + s > y1:
                continue  # overlaps the hand
            patches.append(cv2.resize(frame[py : py + s, px : px + s], (size, size)))
    return patches


class KaggleComposite(Dataset):
    """Kaggle hand cut out from its black background and pasted onto a random room patch."""

    def __init__(self, root, backgrounds, size, transform):
        self.size = size
        self.transform = transform
        self.bg = backgrounds
        self.items = []
        for i, c in enumerate(CLASSES):
            for f in sorted((root / c).glob("*.jpeg")):
                im = cv2.cvtColor(
                    cv2.resize(cv2.imread(str(f)), (size, size)), cv2.COLOR_BGR2RGB
                )
                mask = (im.max(2) > 30).astype(np.uint8)
                mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
                self.items.append(
                    (im, cv2.GaussianBlur(mask.astype(np.float32), (5, 5), 0), i)
                )

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        hand, alpha, y = self.items[i]
        # shrink and place the hand like a padded YOLO crop (hand fills ~65-95% of it)
        s = int(self.size * random.uniform(0.65, 0.95))
        hand, alpha = cv2.resize(hand, (s, s)), cv2.resize(alpha, (s, s))
        # Kaggle skin is pale and evenly lit; vary it towards darker / warmer webcam skin
        hand = np.clip(
            hand.astype(np.float32)
            * random.uniform(0.55, 1.05)
            * np.array([1.0, random.uniform(0.85, 1.0), random.uniform(0.75, 1.0)]),
            0,
            255,
        )
        bg = self.bg[random.randrange(len(self.bg))].astype(np.float32).copy()
        x, yy = random.randint(0, self.size - s), random.randint(0, self.size - s)
        a = alpha[..., None]
        bg[yy : yy + s, x : x + s] = a * hand + (1 - a) * bg[yy : yy + s, x : x + s]
        return self.transform(bg.astype(np.uint8)), y


def main():
    args = arguments(__doc__)
    arch = os.environ.get("ARCH", "myarch")
    constructor, size = ARCHS[arch]
    random.seed(0)
    np.random.seed(0)
    torch.manual_seed(0)
    train_tf = transforms.Compose(
        [
            transforms.ToPILImage(),
            transforms.Resize((size, size)),
            transforms.RandomRotation(15),
            transforms.RandomAffine(0, translate=(0.1, 0.1), scale=(0.85, 1.15)),
            transforms.ColorJitter(
                brightness=(0.5, 1.3), contrast=0.3, saturation=0.3, hue=0.03
            ),
            transforms.RandomApply([transforms.GaussianBlur(3)], p=0.2),
            transforms.ToTensor(),
            transforms.Normalize(MEAN, STD),
        ]
    )
    test_tf = transforms.Compose(
        [
            transforms.ToPILImage(),
            transforms.Resize((size, size)),
            transforms.ToTensor(),
            transforms.Normalize(MEAN, STD),
        ]
    )

    training, validation, test = [
        annotated(args.annotations, split) for split in ("train", "val", "test")
    ]
    backgrounds = background_patches(training, size)
    public = KaggleComposite(args.letters, backgrounds, size, train_tf)
    dataset = ConcatDataset([Crops(training, train_tf)] * 3 + [public])
    model = constructor()
    if args.initial == "imagenet":
        # same as load_pretrained() in Classification.ipynb: copy matching tensors in order
        from torchvision import models

        own, pre = (
            model.state_dict(),
            models.resnet18(weights=models.ResNet18_Weights.IMAGENET1K_V1).state_dict(),
        )
        for (k, v), (_, pv) in zip(own.items(), pre.items()):
            if v.shape == pv.shape:
                own[k] = pv
        model.load_state_dict(own)
    else:
        model.load_state_dict(
            torch.load(args.initial, map_location="cpu", weights_only=True)
        )
    epochs = int(os.environ.get("EPOCHS", "20"))
    max_lr = 0.003 if arch == "myarch" else 0.001
    fit(
        model,
        dataset,
        Crops(validation, test_tf),
        Crops(test, test_tf),
        epochs,
        max_lr,
        args.output,
    )


if __name__ == "__main__":
    main()
