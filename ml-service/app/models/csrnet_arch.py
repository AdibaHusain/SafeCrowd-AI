"""CSRNet architecture matching ml-training/csrnet_partA_v1/weights/csrnet_partA_best.pth.

State-dict keys: frontend.N.*, backend.N.*, out.*   (verified against the checkpoint)
Output is a density map at 1/8 resolution.
"""
import torch.nn as nn


def _make_frontend():
    # First 10 convs of VGG16 (no BatchNorm), 3 max-pools -> conv indices 0,2,5,7,10,12,14,17,19,21
    cfg = [64, 64, "M", 128, 128, "M", 256, 256, 256, "M", 512, 512, 512]
    layers, in_ch = [], 3
    for v in cfg:
        if v == "M":
            layers.append(nn.MaxPool2d(2, 2))
        else:
            layers += [nn.Conv2d(in_ch, v, 3, padding=1), nn.ReLU(inplace=True)]
            in_ch = v
    return nn.Sequential(*layers)


def _make_backend():
    # 6 dilated convs (dilation 2) -> conv indices 0,2,4,6,8,10
    cfg, layers, in_ch = [512, 512, 512, 256, 128, 64], [], 512
    for v in cfg:
        layers += [nn.Conv2d(in_ch, v, 3, padding=2, dilation=2), nn.ReLU(inplace=True)]
        in_ch = v
    return nn.Sequential(*layers)


class CSRNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.frontend = _make_frontend()
        self.backend = _make_backend()
        self.out = nn.Conv2d(64, 1, 1)

    def forward(self, x):
        return self.out(self.backend(self.frontend(x)))
