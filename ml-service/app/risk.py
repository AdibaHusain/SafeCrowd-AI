"""TEMPORARY risk logic: maps a count to (risk_score, alert_level) with fixed thresholds.

The real risk engine (smoothing, zones, early warning) replaces this in Phase 2.
"""
from .config import settings


def simple_risk(count: float):
    score = round(min(1.0, max(0.0, count / settings.critical_at)), 3)
    if count >= settings.critical_at:
        level = "critical"
    elif count >= settings.warning_at:
        level = "warning"
    elif count >= settings.watch_at:
        level = "watch"
    else:
        level = "normal"
    return score, level
