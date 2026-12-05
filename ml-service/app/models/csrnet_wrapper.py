import numpy as np
import torch

from .csrnet_arch import CSRNet

_MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
_STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)


class CSRNetWrapper:
    """CSRNet trained on ShanghaiTech Part A. The checkpoint is a raw state_dict.

    The training code scaled the density map by 64 after 1/8 downsampling, so the SUM of the
    network output is the people count (do not divide by 64).
    """

    def __init__(self, weights_path, device):
        self.device = device
        self.model = CSRNet()
        state = torch.load(weights_path, map_location="cpu", weights_only=False)
        self.model.load_state_dict(state, strict=True)
        self.model.to(device).eval()

    @torch.no_grad()
    def predict(self, rgb: np.ndarray):
        """rgb: HxWx3 uint8. Returns (count: float, density: 2D float array at 1/8 resolution)."""
        x = torch.from_numpy(rgb).permute(2, 0, 1).float().div(255.0).unsqueeze(0)
        x = ((x - _MEAN) / _STD).to(self.device)
        density = self.model(x)[0, 0].float().cpu().numpy()
        return max(0.0, float(density.sum())), density
