"""Vendored P2PNet (Tencent) model code, patched for modern PyTorch.

Source: https://github.com/TencentYoutuResearch/CrowdCounting-P2PNet  (see LICENSE in this folder)
Patches (all marked in git history of this folder):
  - backbone.py : VGG built with pretrained=False (trained weights are loaded from our checkpoint instead)
  - misc.py     : removed old torchvision version check, use torch.nn.functional.interpolate
  - imports made relative so the folder works as a package
"""
from .p2pnet import build


def build_model(args, training=False):
    return build(args, training)
