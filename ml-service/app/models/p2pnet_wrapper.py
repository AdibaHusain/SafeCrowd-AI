import argparse

import numpy as np
import torch
from PIL import Image

from .p2pnet_lib import build_model

_MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
_STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)


class P2PNetWrapper:
    """P2PNet (VGG16-BN backbone, row=2, line=2). Predicts one point per person."""

    def __init__(self, weights_path, device, threshold=0.5):
        self.device, self.threshold = device, threshold
        args = argparse.Namespace(backbone="vgg16_bn", row=2, line=2)
        self.model = build_model(args)
        ckpt = torch.load(weights_path, map_location="cpu", weights_only=False)
        self.model.load_state_dict(ckpt["model"] if "model" in ckpt else ckpt, strict=True)
        self.model.to(device).eval()

    @torch.no_grad()
    def predict(self, rgb: np.ndarray):
        """rgb: HxWx3 uint8. Returns (count: int, points: list[[x, y]]) in pixel coords of `rgb`."""
        h, w = rgb.shape[:2]
        # The network needs sizes divisible by 128 (as in the official run_test.py).
        new_w, new_h = max(128, w // 128 * 128), max(128, h // 128 * 128)
        img = Image.fromarray(rgb).resize((new_w, new_h), Image.LANCZOS)
        x = torch.from_numpy(np.array(img)).permute(2, 0, 1).float().div(255.0).unsqueeze(0)
        x = ((x - _MEAN) / _STD).to(self.device)

        out = self.model(x)
        scores = torch.softmax(out["pred_logits"], -1)[:, :, 1][0]
        points = out["pred_points"][0][scores > self.threshold].cpu().numpy()
        points[:, 0] *= w / new_w          # back to the coordinates of the input image
        points[:, 1] *= h / new_h
        return int(len(points)), points.tolist()
