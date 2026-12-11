"""Loads the three models once and runs the density-gated pipeline.

CSRNet runs on every frame (fast). If its count is below the gate threshold the scene is sparse
and YOLO is used (gives boxes); otherwise the scene is dense and P2PNet is used.
If a model failed to load, the pipeline falls back to the CSRNet count instead of crashing.
"""
import logging
import threading
import time

import torch

from .config import settings
from .risk import simple_risk
from .risk_engine import RiskConfig, RiskEngine, zone_stats
from .utils.image_utils import density_to_png_base64, limit_side

log = logging.getLogger("safecrowd.pipeline")


def _risk_config() -> RiskConfig:
    s = settings
    return RiskConfig(watch_at=s.watch_at, warning_at=s.warning_at, critical_at=s.critical_at,
                      ema_tau_s=s.ema_tau_s, trend_window_s=s.trend_window_s, early_warning_s=s.early_warning_s,
                      min_slope_per_s=s.min_slope_per_s, hysteresis=s.hysteresis,
                      zone_rows=s.zone_rows, zone_cols=s.zone_cols, zone_factor=s.zone_factor)


def _pick_device() -> str:
    if settings.device != "auto":
        return settings.device
    return "cuda" if torch.cuda.is_available() else "cpu"


class Pipeline:
    def __init__(self):
        self.device = _pick_device()
        self.csrnet = self.yolo = self.p2pnet = None
        self.errors = {}
        self._lock = threading.Lock()          # one inference at a time (torch + threads)
        self.risk = RiskEngine(_risk_config())

    # ---- loading -------------------------------------------------------
    def load(self):
        self._try("csrnet", self._load_csrnet)
        self._try("yolo", self._load_yolo)
        self._try("p2pnet", self._load_p2pnet)
        log.info("device=%s loaded=%s errors=%s", self.device, self.status(), self.errors)

    def _try(self, name, fn):
        try:
            setattr(self, name, fn())
        except Exception as exc:               # missing file, version mismatch, ...
            self.errors[name] = f"{type(exc).__name__}: {exc}"
            log.exception("could not load %s", name)

    def _load_csrnet(self):
        from .models.csrnet_wrapper import CSRNetWrapper
        return CSRNetWrapper(settings.csrnet_weights, self.device)

    def _load_yolo(self):
        from .models.yolo_wrapper import YoloWrapper
        return YoloWrapper(settings.yolo_weights, self.device)

    def _load_p2pnet(self):
        from .models.p2pnet_wrapper import P2PNetWrapper
        return P2PNetWrapper(settings.p2pnet_weights, self.device)

    def status(self):
        return {"csrnet": self.csrnet is not None, "yolo": self.yolo is not None,
                "p2pnet": self.p2pnet is not None}

    # ---- inference -----------------------------------------------------
    def _finish(self, t0, model_used, count, boxes, density, session_id=None, use_engine=False):
        extra = {"smoothed_count": None, "trend_per_s": None, "seconds_to_critical": None,
                 "early_warning": None, "zones": None}
        if use_engine:
            # zones always (they only need the density map); smoothing/trend/early warning need a session
            extra["zones"] = zone_stats(density, float(count), self.risk.cfg)
            if session_id:
                r = self.risk.update(session_id, float(count), time.monotonic(), density)
                risk, level = r["risk_score"], r["alert_level"]
                extra.update({k: r[k] for k in ("smoothed_count", "trend_per_s", "seconds_to_critical", "early_warning")})
            else:
                risk, level = simple_risk(count)
        else:
            risk, level = simple_risk(count)
        return {**extra,
            "model_used": model_used,
            "estimated_count": round(float(count), 2),
            "density_map_available": density is not None,
            "density_map_base64": density_to_png_base64(density) if density is not None else None,
            "boxes": boxes,
            "risk_score": risk,
            "alert_level": level,
            "audio_risk": None,
            "inference_time_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    def run_csrnet(self, rgb):
        self._need("csrnet")
        t0 = time.perf_counter()
        with self._lock:
            rgb, _ = limit_side(rgb, settings.max_side)
            count, density = self.csrnet.predict(rgb)
        return self._finish(t0, "csrnet", count, [], density)

    def run_yolo(self, rgb):
        self._need("yolo")
        t0 = time.perf_counter()
        with self._lock:
            count, boxes = self.yolo.predict(rgb)
        return self._finish(t0, "yolo", count, boxes, None)

    def run_p2pnet(self, rgb):
        self._need("p2pnet")
        t0 = time.perf_counter()
        with self._lock:
            rgb, _ = limit_side(rgb, settings.max_side)
            count, _points = self.p2pnet.predict(rgb)
        return self._finish(t0, "p2pnet", count, [], None)

    def run_pipeline(self, rgb, session_id=None):
        self._need("csrnet")                    # the gate itself needs CSRNet
        t0 = time.perf_counter()
        with self._lock:
            small, _ = limit_side(rgb, settings.max_side)
            csr_count, density = self.csrnet.predict(small)

            if csr_count < settings.gate_threshold and self.yolo is not None:
                count, boxes = self.yolo.predict(rgb)
                return self._finish(t0, "yolo", count, boxes, density, session_id, True)
            if csr_count >= settings.gate_threshold and self.p2pnet is not None:
                count, _points = self.p2pnet.predict(small)
                return self._finish(t0, "p2pnet", count, [], density, session_id, True)
            # chosen model is not available -> fall back to the CSRNet count
            return self._finish(t0, "csrnet", csr_count, [], density, session_id, True)

    def _need(self, name):
        if getattr(self, name) is None:
            raise RuntimeError(f"model '{name}' is not loaded: {self.errors.get(name, 'unknown reason')}")


pipeline = Pipeline()
