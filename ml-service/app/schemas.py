"""Response models. They mirror docs/api-contract.md (v0.2), section 4."""
from typing import List, Optional

from pydantic import BaseModel


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float
    confidence: float


class InferenceResult(BaseModel):
    model_used: str                       # "csrnet" | "yolo" | "p2pnet"
    estimated_count: float
    density_map_available: bool = False
    density_map_base64: Optional[str] = None
    boxes: Optional[List[BoundingBox]] = None
    risk_score: float                     # 0.0 - 1.0
    alert_level: str                      # normal | watch | warning | critical
    audio_risk: Optional[float] = None    # filled when the audio branch exists
    inference_time_ms: float
