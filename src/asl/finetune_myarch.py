"""Fine-tune MyArch on annotated hand crops and the full public letter dataset."""

import torch
from torch.utils.data import ConcatDataset
from torchvision import transforms

from .data import Letters, preprocessing
from .finetune import Crops, annotated, arguments, fit
from .models import MyArch


def main():
    args = arguments(__doc__)
    torch.manual_seed(0)

    def crops(split, augment=False):
        transform = transforms.Compose(
            [transforms.ToPILImage(), preprocessing(128, augment)]
        )
        return Crops(annotated(args.annotations, split), transform)

    own = crops("train", True)
    public = Letters(args.letters, preprocessing(128, True))
    dataset = ConcatDataset([own] * 3 + [public])
    model = MyArch()
    model.load_state_dict(
        torch.load(args.initial, map_location="cpu", weights_only=True)
    )
    fit(model, dataset, crops("val"), crops("test"), 15, 0.003, args.output)


if __name__ == "__main__":
    main()
