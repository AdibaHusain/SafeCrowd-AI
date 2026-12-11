"""Risk engine: turns a stream of counts (one session = one camera/video) into a risk score, an alert level
and an early warning. Pure Python + numpy, no models needed, so it is easy to unit-test with fake sequences.

What it does for every frame of a session:
  1. EMA smoothing        one noisy frame must not flip the alert level.
  2. Trend (slope)        least-squares slope of the smoothed count over the last TREND_WINDOW_S seconds.
  3. Time to critical     (critical_at - smoothed) / slope, when the count is rising.
  4. Early warning        if critical is predicted within EARLY_WARNING_S seconds, the level is raised to at least
                          "warning" even though the count itself is still below the warning threshold.
  5. Hysteresis           levels go UP at once, but go DOWN only when the count is clearly below the threshold.
  6. Zones                the density map is split into a rows x cols grid, each zone gets a count and a level.

Time is always passed in (`now`, in seconds), so tests can use fake time.
"""
import threading
from collections import deque
from dataclasses import dataclass, field
from math import exp
from typing import Deque, Dict, List, Optional, Tuple

import numpy as np

LEVELS = ["normal", "watch", "warning", "critical"]


@dataclass
class RiskConfig:
    watch_at: float = 100
    warning_at: float = 200
    critical_at: float = 350
    ema_tau_s: float = 3.0            # smoothing time constant: bigger = smoother but slower to react
    trend_window_s: float = 10.0      # how far back the slope is computed
    min_trend_points: int = 4         # no trend before this many points
    min_slope_per_s: float = 0.5      # slopes below this (people/second) are treated as "flat" (noise)
    early_warning_s: float = 30.0     # warn if critical is predicted within this many seconds
    hysteresis: float = 0.10          # a level is left only when smoothed < threshold * (1 - hysteresis)
    zone_rows: int = 3
    zone_cols: int = 3
    zone_factor: float = 0.5          # a zone is "crowded" at global_threshold * zone_factor
    session_ttl_s: float = 600.0      # forget sessions idle for this long
    max_sessions: int = 200


def level_for(count: float, cfg: RiskConfig, factor: float = 1.0) -> str:
    if count >= cfg.critical_at * factor:
        return "critical"
    if count >= cfg.warning_at * factor:
        return "warning"
    if count >= cfg.watch_at * factor:
        return "watch"
    return "normal"


def zone_stats(density: Optional[np.ndarray], total_count: float, cfg: RiskConfig) -> Optional[dict]:
    """Split the density map into a grid. Zone counts are scaled so they add up to `total_count`
    (the count of the model that was chosen), the density map only supplies the *shape* of the crowd."""
    if density is None or density.ndim != 2 or density.size == 0:
        return None
    d = np.clip(density.astype(np.float64), 0, None)
    rows, cols = cfg.zone_rows, cfg.zone_cols
    h, w = d.shape
    ys = np.linspace(0, h, rows + 1).astype(int)
    xs = np.linspace(0, w, cols + 1).astype(int)
    sums = np.array([[d[ys[r]:ys[r + 1], xs[c]:xs[c + 1]].sum() for c in range(cols)] for r in range(rows)])
    total = sums.sum()
    counts = sums / total * total_count if total > 0 else np.zeros_like(sums)
    levels = [[level_for(float(counts[r, c]), cfg, cfg.zone_factor) for c in range(cols)] for r in range(rows)]
    r, c = np.unravel_index(int(np.argmax(counts)), counts.shape)
    return {
        "rows": rows, "cols": cols,
        "counts": [[round(float(v), 1) for v in row] for row in counts],
        "levels": levels,
        "hotspot": {"row": int(r), "col": int(c), "count": round(float(counts[r, c]), 1),
                    "share": round(float(counts[r, c] / total_count), 3) if total_count > 0 else 0.0},
    }


@dataclass
class _State:
    ema: Optional[float] = None
    last_t: Optional[float] = None
    level: str = "normal"
    history: Deque[Tuple[float, float]] = field(default_factory=deque)   # (t, smoothed)


class RiskEngine:
    def __init__(self, cfg: Optional[RiskConfig] = None):
        self.cfg = cfg or RiskConfig()
        self._sessions: Dict[str, _State] = {}
        self._lock = threading.Lock()      # FastAPI runs requests in threads

    # ---- public ---------------------------------------------------------
    def update(self, session_id: str, count: float, now: float, density: Optional[np.ndarray] = None) -> dict:
        with self._lock:
            return self._update(session_id, count, now, density)

    def _update(self, session_id: str, count: float, now: float, density: Optional[np.ndarray]) -> dict:
        cfg = self.cfg
        self._evict(now)
        st = self._sessions.setdefault(session_id, _State())

        # 1. EMA with time-based alpha (works for any frame rate, also if frames arrive unevenly)
        if st.ema is None:
            st.ema = float(count)
        else:
            dt = max(now - st.last_t, 1e-3)
            alpha = 1.0 - exp(-dt / cfg.ema_tau_s)
            st.ema += alpha * (count - st.ema)
        st.last_t = now
        smoothed = st.ema

        # 2. trend over the recent window
        st.history.append((now, smoothed))
        while st.history and now - st.history[0][0] > cfg.trend_window_s:
            st.history.popleft()
        slope = self._slope(st.history)

        # 3. time to critical
        ttc: Optional[float] = None
        if smoothed >= cfg.critical_at:
            ttc = 0.0
        elif slope is not None and slope >= cfg.min_slope_per_s:
            ttc = (cfg.critical_at - smoothed) / slope

        # 4. level from the smoothed count, with hysteresis
        level = self._level_with_hysteresis(st.level, smoothed)
        early = bool(ttc is not None and 0 < ttc <= cfg.early_warning_s)
        if early and LEVELS.index(level) < LEVELS.index("warning"):
            level = "warning"
        st.level = level

        # 5. risk score 0..1 : the larger of "how full" and "how soon"
        count_risk = min(1.0, smoothed / cfg.critical_at)
        soon_risk = 0.0
        if ttc is not None:
            soon_risk = 1.0 if ttc == 0 else 0.9 * max(0.0, 1.0 - ttc / cfg.early_warning_s)
        risk = round(max(count_risk, soon_risk), 3)

        return {
            "risk_score": risk,
            "alert_level": level,
            "smoothed_count": round(smoothed, 2),
            "trend_per_s": None if slope is None else round(slope, 3),
            "seconds_to_critical": None if ttc is None else round(ttc, 1),
            "early_warning": early,
            "zones": zone_stats(density, float(count), cfg),
        }

    def reset(self, session_id: str):
        self._sessions.pop(session_id, None)

    def active_sessions(self) -> int:
        return len(self._sessions)

    # ---- internals ------------------------------------------------------
    def _slope(self, hist) -> Optional[float]:
        if len(hist) < self.cfg.min_trend_points:
            return None
        t = np.array([p[0] for p in hist]); y = np.array([p[1] for p in hist])
        if t[-1] - t[0] < 1e-6:
            return None
        return float(np.polyfit(t - t[0], y, 1)[0])

    def _level_with_hysteresis(self, current: str, smoothed: float) -> str:
        cfg = self.cfg
        raw = level_for(smoothed, cfg)
        if LEVELS.index(raw) >= LEVELS.index(current):
            return raw                                    # going up (or same): immediately
        # going down: only drop to the level the count is *clearly* below
        thresholds = {"watch": cfg.watch_at, "warning": cfg.warning_at, "critical": cfg.critical_at}
        level = current
        while level != "normal" and smoothed < thresholds[level] * (1 - cfg.hysteresis):
            level = LEVELS[LEVELS.index(level) - 1]
        return level

    def _evict(self, now: float):
        ttl = self.cfg.session_ttl_s
        for sid in [s for s, st in self._sessions.items() if st.last_t is not None and now - st.last_t > ttl]:
            del self._sessions[sid]
        if len(self._sessions) >= self.cfg.max_sessions:                    # safety net
            oldest = min(self._sessions, key=lambda s: self._sessions[s].last_t or 0)
            del self._sessions[oldest]
