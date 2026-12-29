import torch.nn as nn

CLASSES = [str(d) for d in range(10)] + [chr(c) for c in range(ord("a"), ord("z") + 1)]
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


# ---- models: copied from Classification.ipynb so the saved state_dicts load ----
class MyArch(nn.Module):
    def __init__(self, num_classes=36):
        super().__init__()

        def block(i, o):
            return [nn.Conv2d(i, o, 3, 1, 1, bias=False), nn.BatchNorm2d(o), nn.ReLU()]

        self.block1 = nn.Sequential(*block(3, 16), nn.MaxPool2d(2, 2))
        self.block2 = nn.Sequential(*block(16, 32), nn.MaxPool2d(2, 2))
        self.block3 = nn.Sequential(*block(32, 64), nn.MaxPool2d(2, 2))
        self.block4 = nn.Sequential(
            *block(64, 128), nn.AdaptiveAvgPool2d(1), nn.Flatten()
        )
        self.classifier = nn.Sequential(nn.Dropout(0.3), nn.Linear(128, num_classes))

    def forward(self, x):
        return self.classifier(self.block4(self.block3(self.block2(self.block1(x)))))


class BasicBlock(nn.Module):
    def __init__(self, in_ch, out_ch, stride=1):
        super().__init__()
        self.conv1 = nn.Conv2d(in_ch, out_ch, 3, stride, 1, bias=False)
        self.bn1 = nn.BatchNorm2d(out_ch)
        self.conv2 = nn.Conv2d(out_ch, out_ch, 3, 1, 1, bias=False)
        self.bn2 = nn.BatchNorm2d(out_ch)
        self.relu = nn.ReLU()
        self.downsample = None
        if stride != 1 or in_ch != out_ch:
            self.downsample = nn.Sequential(
                nn.Conv2d(in_ch, out_ch, 1, stride, bias=False), nn.BatchNorm2d(out_ch)
            )

    def forward(self, x):
        identity = x if self.downsample is None else self.downsample(x)
        z = self.relu(self.bn1(self.conv1(x)))
        return self.relu(self.bn2(self.conv2(z)) + identity)


class ResNet18(nn.Module):
    def __init__(self, num_classes=36):
        super().__init__()
        self.block1 = nn.Sequential(
            nn.Conv2d(3, 64, 7, 2, 3, bias=False),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.MaxPool2d(3, 2, 1),
        )
        self.block2 = nn.Sequential(BasicBlock(64, 64), BasicBlock(64, 64))
        self.block3 = nn.Sequential(BasicBlock(64, 128, 2), BasicBlock(128, 128))
        self.block4 = nn.Sequential(BasicBlock(128, 256, 2), BasicBlock(256, 256))
        self.block5 = nn.Sequential(BasicBlock(256, 512, 2), BasicBlock(512, 512))
        self.block6 = nn.Sequential(
            nn.AdaptiveAvgPool2d((1, 1)), nn.Flatten(), nn.Linear(512, num_classes)
        )

    def forward(self, x):
        return self.block6(
            self.block5(self.block4(self.block3(self.block2(self.block1(x)))))
        )


ARCHS = {"myarch": (MyArch, 128), "resnet18": (ResNet18, 224)}
