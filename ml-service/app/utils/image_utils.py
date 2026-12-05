import base64

import cv2
import numpy as np


def decode_image(data: bytes) -> np.ndarray:
    """Bytes (jpg/png) -> RGB uint8 array (H, W, 3). Raises ValueError if it is not an image."""
    arr = np.frombuffer(data, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Uploaded file is not a valid JPEG/PNG image.")
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


def limit_side(rgb: np.ndarray, max_side: int):
    """Downscale so the longer side is <= max_side. Returns (image, scale) where scale = new/old."""
    h, w = rgb.shape[:2]
    longest = max(h, w)
    if longest <= max_side:
        return rgb, 1.0
    scale = max_side / longest
    out = cv2.resize(rgb, (int(round(w * scale)), int(round(h * scale))), interpolation=cv2.INTER_AREA)
    return out, scale


def density_to_png_base64(density: np.ndarray, out_width: int = 480) -> str:
    """Density map (any size) -> colour heatmap PNG, base64 string (no 'data:' prefix)."""
    d = np.clip(density.astype(np.float32), 0, None)
    peak = float(d.max())
    d = d / peak if peak > 0 else d
    gray = (d * 255).astype(np.uint8)
    h, w = gray.shape
    out_h = max(1, int(round(out_width * h / w)))
    gray = cv2.resize(gray, (out_width, out_h), interpolation=cv2.INTER_CUBIC)
    colour = cv2.applyColorMap(gray, cv2.COLORMAP_JET)
    ok, buf = cv2.imencode(".png", colour)
    if not ok:
        raise RuntimeError("PNG encoding failed")
    return base64.b64encode(buf.tobytes()).decode("ascii")
