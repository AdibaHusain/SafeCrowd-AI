"""Pure unit tests with fake sequences (no models, no server).   Run from ml-service/:  pytest tests/test_risk_engine.py -q"""
import numpy as np
import pytest

from app.risk_engine import RiskConfig, RiskEngine, zone_stats


def run(engine, counts, fps=1.0, sid="s", start=0.0):
    out = []
    for i, c in enumerate(counts):
        out.append(engine.update(sid, c, start + i / fps))
    return out


def test_empty_stable_scene_is_normal():
    res = run(RiskEngine(), [20] * 30)
    assert all(r["alert_level"] == "normal" for r in res)
    assert all(r["early_warning"] is False for r in res)
    assert res[-1]["risk_score"] < 0.1


def test_single_spike_does_not_raise_alert():
    counts = [50] * 20 + [500] + [50] * 10          # one bad frame (e.g. detector glitch)
    res = run(RiskEngine(), counts)
    assert max(r["alert_level"] == "critical" for r in res) is False or all(r["alert_level"] != "critical" for r in res)


def test_sustained_high_count_reaches_critical():
    res = run(RiskEngine(), [400] * 20)
    assert res[-1]["alert_level"] == "critical"
    assert res[-1]["seconds_to_critical"] == 0
    assert res[-1]["risk_score"] == 1.0


def test_ramp_gives_early_warning_before_critical():
    """Crowd grows 100 -> 450 over 70 s (5 people/s). Warning must come before the count itself reaches critical."""
    e = RiskEngine()
    counts = [100 + 5 * t for t in range(71)]
    res = run(e, counts)
    first_warning = next(i for i, r in enumerate(res) if r["alert_level"] in ("warning", "critical"))
    first_critical = next(i for i, r in enumerate(res) if r["alert_level"] == "critical")
    first_early = next(i for i, r in enumerate(res) if r["early_warning"])
    assert first_early < first_critical
    assert first_warning < first_critical
    assert res[first_early]["seconds_to_critical"] <= 30
    # the plain threshold rule (count >= 350) would only fire at t=50; early warning must beat that by several seconds
    plain_critical = next(i for i, c in enumerate(counts) if c >= 350)
    assert plain_critical - first_early >= 5


def test_flat_noisy_crowd_has_no_early_warning():
    rng = np.random.default_rng(1)
    counts = (150 + rng.normal(0, 8, 60)).tolist()
    res = run(RiskEngine(), counts)
    assert not any(r["early_warning"] for r in res)


def test_hysteresis_stops_flapping():
    e = RiskEngine()
    run(e, [210] * 10)                                  # warning
    r = run(e, [195] * 8, start=10)[-1]                 # just under 200: must NOT drop to watch yet (needs < 180)
    assert r["alert_level"] == "warning"
    r = run(e, [150] * 20, start=18)[-1]                # clearly lower: drops
    assert r["alert_level"] == "watch"


def test_sessions_are_independent_and_evicted():
    e = RiskEngine(RiskConfig(session_ttl_s=60))
    e.update("a", 400, 0); e.update("a", 400, 1)
    assert e.update("b", 10, 1)["alert_level"] == "normal"
    assert e.active_sessions() == 2
    e.update("b", 10, 200)                              # "a" idle for > 60 s -> forgotten
    assert e.active_sessions() == 1
    e.reset("b")
    assert e.active_sessions() == 0


def test_uneven_frame_rate_still_works():
    e = RiskEngine()
    for t in [0, 0.2, 0.9, 1.0, 3.0, 3.1, 6.0]:
        r = e.update("s", 100, t)
    assert r["smoothed_count"] == pytest.approx(100)


def test_zones_sum_to_count_and_find_hotspot():
    d = np.zeros((90, 90)); d[0:30, 0:30] = 1.0         # everything in the top-left zone
    z = zone_stats(d, 300.0, RiskConfig())
    assert z["hotspot"] == {"row": 0, "col": 0, "count": 300.0, "share": 1.0}
    assert z["levels"][0][0] == "critical"              # 300 >= 350 * 0.5
    assert z["levels"][1][1] == "normal"
    assert sum(sum(r) for r in z["counts"]) == pytest.approx(300.0, abs=0.5)


def test_zones_none_without_density():
    assert zone_stats(None, 100, RiskConfig()) is None
    assert zone_stats(np.zeros((9, 9)), 100, RiskConfig())["hotspot"]["count"] == 0.0
