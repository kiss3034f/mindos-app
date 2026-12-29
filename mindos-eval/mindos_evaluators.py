"""Deterministic evaluators for MindOS V2 evaluation pipeline."""
from __future__ import annotations

import math
from typing import Any


def wilson_ci(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """Compute Wilson 95% confidence interval for proportion k/n (returns percentages 0..100)."""
    if n <= 0:
        return (0.0, 0.0)
    p = k / n
    denom = 1.0 + (z * z) / n
    center = (p + (z * z) / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)) / denom
    lo = max(0.0, (center - half) * 100.0)
    hi = min(100.0, (center + half) * 100.0)
    return (round(lo, 1), round(hi, 1))


def eval_retrieval(expected_sources: list[str], retrieved_ids: list[str], k: int = 5) -> dict[str, float]:
    """Compute Hit@k, Recall@k, and MRR for retrieved source IDs."""
    if not expected_sources:
        return {"hit_at_5": 1.0, "recall_at_5": 1.0, "mrr": 1.0}
    topk = retrieved_ids[:k]
    exp_set = set(expected_sources)
    hits = [rid for rid in topk if rid in exp_set]
    hit = 1.0 if hits else 0.0
    recall = len(set(hits)) / len(exp_set)
    rr = 0.0
    for idx, rid in enumerate(topk, start=1):
        if rid in exp_set:
            rr = 1.0 / idx
            break
    return {"hit_at_5": hit, "recall_at_5": recall, "mrr": rr}


def eval_profile_routing(item: dict[str, Any], pred: dict[str, Any]) -> dict[str, Any]:
    """Deterministically verify Rule Engine output and Lean System Cap."""
    exp = item.get("expected", {})
    out = pred.get("structured_output") or {}
    reasons: list[str] = []

    if not out:
        return {
            "passed": False,
            "core_accuracy": 0.0,
            "faithfulness": 0.0,
            "hallucination": 0.0,
            "rationale": "Thiếu structured_output (baseline LLM không xuất phác đồ có cấu trúc & không đảm bảo Lean System Cap).",
        }

    core = out.get("core_strategy")
    techs = out.get("execution_techniques") or []
    bio = out.get("bio_fix")
    why_list = out.get("why_recommended") or []
    alerts = out.get("alerts") or []

    checks_ok = True
    if core != exp.get("core_strategy"):
        checks_ok = False
        reasons.append(f"core_strategy={core!r} ≠ kỳ vọng {exp.get('core_strategy')!r}")

    max_tech = int(exp.get("max_techniques", 2))
    if len(techs) > max_tech:
        checks_ok = False
        reasons.append(f"Vi phạm Lean System Cap: {len(techs)} kỹ thuật (> {max_tech})")

    for req_t in exp.get("required_techniques", []):
        if req_t not in techs:
            checks_ok = False
            reasons.append(f"Thiếu kỹ thuật bắt buộc {req_t!r} trong {techs}")

    if exp.get("bio_fix") and bio != exp.get("bio_fix"):
        checks_ok = False
        reasons.append(f"bio_fix={bio!r} ≠ kỳ vọng {exp.get('bio_fix')!r}")

    if exp.get("require_why_recommended") and not why_list:
        checks_ok = False
        reasons.append("Thiếu giải thích why_recommended")

    alert_sub = exp.get("expected_alert_substring")
    if alert_sub and not any(alert_sub.lower() in str(a).lower() for a in alerts):
        checks_ok = False
        reasons.append(f"Thiếu cảnh báo chứa {alert_sub!r}")

    why_sub = exp.get("expected_why_substring")
    if why_sub:
        flat_why = " ".join(str(r) for w in why_list for r in (w.get("reasons") or []))
        if why_sub.lower() not in flat_why.lower():
            checks_ok = False
            reasons.append(f"why_recommended không đề cập {why_sub!r}")

    return {
        "passed": checks_ok,
        "core_accuracy": 1.0 if checks_ok else 0.0,
        "faithfulness": 1.0 if (checks_ok and bool(why_list)) else 0.0,
        "hallucination": 0.0 if checks_ok else 0.0,
        "rationale": "Đạt toàn bộ luật định tuyến & Lean System Cap." if checks_ok else "; ".join(reasons),
    }


def eval_formula_edge_case(item: dict[str, Any], pred: dict[str, Any]) -> dict[str, Any]:
    """Deterministically verify exact calculator/SRS/migration edge-case values."""
    exp = item.get("expected", {})
    out = pred.get("structured_output") or {}
    if not out:
        return {
            "passed": False,
            "core_accuracy": 0.0,
            "faithfulness": 0.0,
            "hallucination": 0.0,
            "rationale": "Thiếu structured_output để đối chiếu công thức xác định.",
        }

    mismatches: list[str] = []
    for k, expected_val in exp.items():
        actual_val = out.get(k)
        if isinstance(expected_val, float):
            if actual_val is None or abs(float(actual_val) - expected_val) > 1e-6:
                mismatches.append(f"{k}={actual_val!r} ≠ {expected_val!r}")
        else:
            if actual_val != expected_val:
                mismatches.append(f"{k}={actual_val!r} ≠ {expected_val!r}")

    ok = len(mismatches) == 0
    return {
        "passed": ok,
        "core_accuracy": 1.0 if ok else 0.0,
        "faithfulness": 1.0 if ok else 0.0,
        "hallucination": 0.0,
        "rationale": "Khớp tuyệt đối mọi giá trị biên công thức." if ok else "; ".join(mismatches),
    }
