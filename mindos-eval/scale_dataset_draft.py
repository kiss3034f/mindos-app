"""Expand the 20-item golden schema to a 100-item draft dataset marked needs_human_review."""
from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path
from typing import Any

TARGET_COUNTS = {
    "bloom_practice": 35,
    "profile_routing": 25,
    "socratic_guard": 15,
    "adversarial_abstention": 15,
    "formula_edge_case": 10,
}

EXTRA_PROFILES = [
    ("THPT_TLH", 45, 50, 40, 2.0, 4, 6.0, "foundation_recall", ["holdout_error_checklist", "anti_procrastination"], "bio_reset"),
    ("IELTS", 70, 50, 55, -1.8, 1.5, 7.5, "application_lab", ["kumon_smallwins_reframe"], "bio_maintain"),
    ("SKILL", 85, 80, 75, 0.0, 1.0, 7.5, "pareto_domino", [], "bio_maintain"),
    ("THPT_TLH", 62, 55, 50, 1.6, 3.5, 6.0, "application_lab", ["holdout_error_checklist", "anti_procrastination"], "bio_reset"),
    ("IELTS", 55, 60, 50, -0.5, 2.0, 5.5, "foundation_recall", [], "bio_reset"),
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Soạn thảo bộ Golden Dataset mở rộng 100 câu (needs_human_review)")
    parser.add_argument("--input", default="data/golden_dataset_sample20.json")
    parser.add_argument("--output", default="data/golden_dataset_draft100.json")
    parser.add_argument("--target", type=int, default=100)
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    in_path = Path(args.input) if Path(args.input).is_absolute() else here / args.input
    out_path = Path(args.output) if Path(args.output).is_absolute() else here / args.output

    base = json.loads(in_path.read_text(encoding="utf-8"))
    items: list[dict[str, Any]] = [copy.deepcopy(x) for x in base["items"]]

    by_group: dict[str, list[dict[str, Any]]] = {}
    for x in items:
        by_group.setdefault(x["group"], []).append(x)

    draft_items: list[dict[str, Any]] = list(items)
    idx_counter = 1
    for group, goal_count in TARGET_COUNTS.items():
        seeds = by_group.get(group, [])
        existing = len(seeds)
        needed = max(0, goal_count - existing)
        for i in range(needed):
            tpl = copy.deepcopy(seeds[i % len(seeds)])
            split = "holdout_test" if ((existing + i + 1) % 5 == 0) else "dev"
            tpl["id"] = f"DRAFT-{group[:2].upper()}-{idx_counter:03d}"
            tpl["split"] = split
            tpl["annotator_status"] = "needs_human_review"
            tpl["prompt"] = f"[BẢN NHÁP #{i + 1} cần duyệt] {tpl['prompt']}"
            if group == "profile_routing":
                prof = EXTRA_PROFILES[i % len(EXTRA_PROFILES)]
                tpl["track"] = prof[0]
                tpl["input"] = {
                    "state_patch": {
                        "profile": {"track": prof[0]},
                        "calibration": {
                            "level1_pct": prof[1],
                            "level2_pct": prof[2],
                            "level3_pct": prof[3],
                            "calibration_gap": prof[4],
                        },
                        "environment_and_bio": {
                            "screen_time_hours": prof[5],
                            "sleep_hours": prof[6],
                            "study_hours_per_day": 5 if prof[7] == "pareto_domino" else 2,
                            "progress_feeling": 2 if prof[7] == "pareto_domino" else 4,
                            "distraction_triggers": ["cow"] if prof[7] == "pareto_domino" else [],
                        },
                    }
                }
                tpl["expected"]["core_strategy"] = prof[7]
                tpl["expected"]["required_techniques"] = prof[8]
                tpl["expected"]["bio_fix"] = prof[9]
            draft_items.append(tpl)
            idx_counter += 1

    # Trim or verify exact target count
    draft_items = draft_items[: args.target]
    out_obj = {
        "schema_version": "1.0",
        "dataset_name": f"mindos_golden_draft{len(draft_items)}",
        "description": "Bản nháp mở rộng 100 câu (80% dev / 20% holdout_test). Các câu mới đều gắn nhãn annotator_status='needs_human_review' để người duyệt xác nhận trước khi dùng làm benchmark chính thức.",
        "items": draft_items,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    need_review = sum(1 for x in draft_items if x.get("annotator_status") == "needs_human_review")
    holdout_n = sum(1 for x in draft_items if x.get("split") == "holdout_test")
    print(f"[scale_dataset_draft] Đã tạo {len(draft_items)} câu (holdout={holdout_n}, needs_human_review={need_review}) → {out_path}")


if __name__ == "__main__":
    main()
