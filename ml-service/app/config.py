"""All settings in one place. Every value can be overridden with an environment variable (see .env.example)."""
import os
from dataclasses import dataclass, field
from pathlib import Path

SERVICE_ROOT = Path(__file__).resolve().parents[1]        # .../ml-service
REPO_ROOT = SERVICE_ROOT.parent                           # .../SafeCrowd-AI


def _env(name: str, default):
    return os.environ.get(name, default)


@dataclass
class Settings:
    csrnet_weights: Path = field(default_factory=lambda: Path(_env(
        "CSRNET_WEIGHTS", REPO_ROOT / "ml-training/csrnet_partA_v1/weights/csrnet_partA_best.pth")))
    yolo_weights: Path = field(default_factory=lambda: Path(_env(
        "YOLO_WEIGHTS", REPO_ROOT / "ml-training/yolov9m/weights/best_v2.pt")))
    p2pnet_weights: Path = field(default_factory=lambda: Path(_env(
        "P2PNET_WEIGHTS", REPO_ROOT / "ml-training/p2pnet/SHTechA.pth")))

    # Gate: CSRNet count below this -> YOLO (sparse scene), otherwise -> P2PNet (dense scene).
    # Starting value only; it is tuned later with the offline ablation.
    gate_threshold: float = float(_env("GATE_THRESHOLD", 100))

    # Images with a longer side than this are downscaled before inference (saves memory / time).
    max_side: int = int(_env("MAX_SIDE", 1536))

    # "auto" = cuda if available, else cpu
    device: str = _env("DEVICE", "auto")

    # Initial alert thresholds on the count (see docs/api-contract.md, section 3.1).
    watch_at: float = float(_env("WATCH_AT", 100))
    warning_at: float = float(_env("WARNING_AT", 200))
    critical_at: float = float(_env("CRITICAL_AT", 350))


settings = Settings()
