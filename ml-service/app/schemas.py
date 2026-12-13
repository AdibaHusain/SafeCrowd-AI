"""Response models. They mirror docs/api-contract.md (v0.2), section 4."""
from typing import Any, Dict, List, Optional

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
    # Added in contract v0.3. Filled by /infer/pipeline only (null on the single-model endpoints).
    smoothed_count: Optional[float] = None
    trend_per_s: Optional[float] = None            # people per second, positive = growing
    seconds_to_critical: Optional[float] = None    # null = not growing / unknown, 0 = already critical
    early_warning: Optional[bool] = None
    zones: Optional[Dict[str, Any]] = None


class AudioLabel(BaseModel):
    label: str
    score: float


class AudioResult(BaseModel):
    audio_risk: float                     # 0.0 - 1.0
    top_labels: List[AudioLabel]
    inference_time_ms: float
