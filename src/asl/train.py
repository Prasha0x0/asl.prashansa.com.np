"""Train MyArch on a random split or hold out all pictures of one hand."""

import argparse
import copy
import json
from pathlib import Path

import torch
from torch.utils.data import DataLoader, Subset

from .data import Letters, preprocessing, split
from .models import MyArch


@torch.inference_mode()
def score(model, loader):
    model.eval()
    return sum(int((model(x).argmax(1) == y).sum()) for x, y in loader)


def train(root, hand=None, workers=4, epochs=10, save=None):
    torch.manual_seed(0)
    evaluation = Letters(root, preprocessing(128))
    tr, va, te = split(evaluation, hand)

    def loader(dataset, ids, shuffle=False):
        return DataLoader(
            Subset(dataset, list(ids)),
            batch_size=16,
            shuffle=shuffle,
            num_workers=workers,
        )

    training = loader(Letters(root, preprocessing(128, True)), tr, True)
    validation = loader(evaluation, va)
    model = MyArch().to(memory_format=torch.channels_last)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=0.003, epochs=epochs, steps_per_epoch=len(training)
    )
    best = -1
    epochs_correct = []
    for epoch in range(epochs):
        model.train()
        for x, y in training:
            optimizer.zero_grad()
            torch.nn.functional.cross_entropy(model(x), y).backward()
            optimizer.step()
            scheduler.step()
        correct = score(model, validation)
        epochs_correct.append(correct)
        if correct > best:
            best = correct
            state = copy.deepcopy(model.state_dict())
        print(f"Epoch {epoch + 1}/{epochs}, validation {correct}/{len(va)}", flush=True)
    model.load_state_dict(state)
    if save:
        torch.save(state, save)
    return dict(
        held_hand=hand,
        train=len(tr),
        validation=len(va),
        test=len(te),
        correct=score(model, loader(evaluation, te)),
        validation_correct=epochs_correct,
        seed=0,
        epochs=epochs,
        workers=workers,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("--hand", type=int, choices=range(1, 6))
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--result", required=True, type=Path)
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(args.threads)
    args.result.write_text(
        json.dumps(train(args.data, args.hand, args.workers, save=args.save), indent=2)
        + "\n"
    )
