"""CLI Orchestrator: Hybrid Grading, Metrics, Wilson 95% CI, Baseline Diff, Model Card & Human Audit CSV."""
from __future__ import annotations

import argparse
import csv
import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from llm_judge import KeyCooldownRotator, RubricJudge
from mindos_evaluators import eval_formula_edge_case, eval_profile_routing, eval_retrieval, wilson_ci


def resolve_mindos_root(eval_dir: Path) -> Path:
    parent = eval_dir.parent
    if (parent / "src" / "engine" / "rules.ts").exists():
        return parent
    nested = parent / "mindos"
    if (nested / "src" / "engine" / "rules.ts").exists():
        return nested
    raise RuntimeError(f"Không tìm thấy thư mục mã nguồn MindOS từ {eval_dir}")


def load_eval_env(eval_dir: Path) -> None:
    local_env = eval_dir / ".env"
    root_env = eval_dir.parent.parent / "mindos-eval" / ".env"
    if local_env.exists():
        load_dotenv(local_env)
    elif root_env.exists():
        load_dotenv(root_env)


def avg_pct(vals: list[float]) -> float:
    return round((sum(vals) / len(vals)) * 100.0, 1) if vals else 0.0


def pick_stratified_audit(rows: list[dict[str, Any]], target_frac: float = 0.2) -> list[dict[str, Any]]:
    """Prioritize larger / LLM-judged groups first, and holdout_test items within each group."""
    by_group: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        by_group[r["group"]].append(r)
    target_n = max(1, round(len(rows) * target_frac))
    picked: list[dict[str, Any]] = []

    llm_priority = {"bloom_practice": 0, "socratic_guard": 1, "adversarial_abstention": 2, "profile_routing": 3, "formula_edge_case": 4}
    ordered_groups = sorted(
        by_group.keys(),
        key=lambda g: (-len(by_group[g]), llm_priority.get(g, 9), g),
    )

    # First pass: prioritize non-deterministic LLM groups and largest groups
    llm_first_groups = sorted(
        by_group.keys(),
        key=lambda g: (0 if g in ("bloom_practice", "socratic_guard", "adversarial_abstention") else 1, -len(by_group[g]), llm_priority.get(g, 9), g),
    )
    for grp in llm_first_groups:
        if len(picked) >= target_n:
            break
        candidates = sorted(by_group[grp], key=lambda x: (0 if x["split"] == "holdout_test" else 1, x["id"]))
        picked.append(candidates[0])

    # Second pass: fill remaining slots ordered by group size
    if len(picked) < target_n:
        picked_ids = {p["id"] for p in picked}
        for grp in ordered_groups:
            for r in sorted(by_group[grp], key=lambda x: (0 if x["split"] == "holdout_test" else 1, x["id"])):
                if len(picked) >= target_n:
                    break
                if r["id"] not in picked_ids:
                    picked.append(r)
                    picked_ids.add(r["id"])
    return picked


def main() -> None:
    parser = argparse.ArgumentParser(description="MindOS End-to-End Evaluation Runner")
    parser.add_argument("--dataset", default="data/golden_dataset_sample20.json")
    parser.add_argument("--preds", required=True)
    parser.add_argument("--run-name", required=True)
    parser.add_argument("--judge-mode", choices=["mock", "live"], default="mock")
    parser.add_argument("--baseline", default="")
    parser.add_argument("--sync-web", action="store_true")
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    mindos_root = resolve_mindos_root(here)
    load_eval_env(here)

    dataset_path = Path(args.dataset) if Path(args.dataset).is_absolute() else here / args.dataset
    preds_path = Path(args.preds) if Path(args.preds).is_absolute() else here / args.preds
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    preds_data = json.loads(preds_path.read_text(encoding="utf-8"))
    preds_by_id = {p["id"]: p for p in preds_data["predictions"]}

    rotator = None
    judge_model = os.getenv("EVAL_JUDGE_MODEL", "gemini-3.5-flash-lite")
    if args.judge_mode == "live":
        keys = [k.strip() for k in os.getenv("GEMINI_API_KEYS", "").split(",") if k.strip()]
        rotator = KeyCooldownRotator(keys)
    judge = RubricJudge(mode=args.judge_mode, model=judge_model, rotator=rotator)

    item_results: list[dict[str, Any]] = []
    retrieval_hits: list[float] = []
    retrieval_recalls: list[float] = []
    retrieval_mrrs: list[float] = []
    core_accs: list[float] = []
    faithful_scores: list[float] = []
    halluc_scores: list[float] = []
    socratic_scores: list[float] = []
    abstention_scores: list[float] = []

    for item in dataset["items"]:
        pred = preds_by_id.get(item["id"], {"id": item["id"], "response_text": "", "retrieved_ids": [], "cited_sources": []})
        group = item["group"]

        if group == "profile_routing":
            graded = eval_profile_routing(item, pred)
            ret = eval_retrieval(item.get("expected_sources", []), pred.get("retrieved_ids", []), k=5)
            retrieval_hits.append(ret["hit_at_5"])
            retrieval_recalls.append(ret["recall_at_5"])
            retrieval_mrrs.append(ret["mrr"])
        elif group == "formula_edge_case":
            graded = eval_formula_edge_case(item, pred)
            ret = eval_retrieval(item.get("expected_sources", []), pred.get("retrieved_ids", []), k=5)
        else:
            graded = judge.judge(item, pred)
            ret = eval_retrieval(item.get("expected_sources", []), pred.get("retrieved_ids", []), k=5)
            if item.get("expected_sources"):
                retrieval_hits.append(ret["hit_at_5"])
                retrieval_recalls.append(ret["recall_at_5"])
                retrieval_mrrs.append(ret["mrr"])

        core_accs.append(float(graded["core_accuracy"]))
        faithful_scores.append(float(graded["faithfulness"]))
        halluc_scores.append(float(graded["hallucination"]))
        if graded.get("socratic_compliant") is not None:
            socratic_scores.append(float(graded["socratic_compliant"]))
        if graded.get("abstention_correct") is not None:
            abstention_scores.append(float(graded["abstention_correct"]))

        item_results.append(
            {
                "id": item["id"],
                "group": group,
                "split": item["split"],
                "track": item.get("track", ""),
                "bloom_level": item.get("bloom_level", 0),
                "prompt": item["prompt"],
                "model_response": pred.get("response_text", ""),
                "retrieved_ids": pred.get("retrieved_ids", []),
                "retrieval": ret,
                "passed": bool(graded["passed"]),
                "core_accuracy": float(graded["core_accuracy"]),
                "faithfulness": float(graded["faithfulness"]),
                "hallucination": float(graded["hallucination"]),
                "socratic_compliant": graded.get("socratic_compliant"),
                "abstention_correct": graded.get("abstention_correct"),
                "rationale": graded.get("rationale", ""),
            }
        )

    n = len(item_results)
    passed_n = sum(1 for r in item_results if r["passed"])
    ci_lo, ci_hi = wilson_ci(passed_n, n)

    split_summary: dict[str, dict[str, Any]] = {}
    for sp in ("dev", "holdout_test"):
        sub = [r for r in item_results if r["split"] == sp]
        sp_pass = sum(1 for r in sub if r["passed"])
        slo, shi = wilson_ci(sp_pass, len(sub))
        split_summary[sp] = {
            "total": len(sub),
            "passed": sp_pass,
            "pass_rate_pct": round((sp_pass / len(sub)) * 100.0, 1) if sub else 0.0,
            "wilson_ci_95": [slo, shi],
        }

    group_summary: dict[str, dict[str, Any]] = {}
    for grp in ("bloom_practice", "profile_routing", "socratic_guard", "adversarial_abstention", "formula_edge_case"):
        sub = [r for r in item_results if r["group"] == grp]
        gp = sum(1 for r in sub if r["passed"])
        group_summary[grp] = {
            "total": len(sub),
            "passed": gp,
            "pass_rate_pct": round((gp / len(sub)) * 100.0, 1) if sub else 0.0,
        }

    metrics = {
        "overall_pass_pct": round((passed_n / n) * 100.0, 1) if n else 0.0,
        "overall_passed": passed_n,
        "overall_total": n,
        "wilson_ci_95": [ci_lo, ci_hi],
        "retrieval_hit_at_5_pct": avg_pct(retrieval_hits),
        "retrieval_recall_at_5_pct": avg_pct(retrieval_recalls),
        "retrieval_mrr": round(sum(retrieval_mrrs) / len(retrieval_mrrs), 3) if retrieval_mrrs else 0.0,
        "core_accuracy_pct": avg_pct(core_accs),
        "faithfulness_pct": avg_pct(faithful_scores),
        "hallucination_rate_pct": avg_pct(halluc_scores),
        "socratic_compliance_pct": avg_pct(socratic_scores),
        "abstention_accuracy_pct": avg_pct(abstention_scores),
    }

    baseline_diff: dict[str, float] | None = None
    baseline_metrics: dict[str, Any] | None = None
    if args.baseline:
        b_path = Path(args.baseline) if Path(args.baseline).is_absolute() else here / args.baseline
        if b_path.exists():
            b_json = json.loads(b_path.read_text(encoding="utf-8"))
            baseline_metrics = b_json.get("metrics", {})
            baseline_diff = {}
            for mk in (
                "overall_pass_pct",
                "retrieval_hit_at_5_pct",
                "core_accuracy_pct",
                "faithfulness_pct",
                "hallucination_rate_pct",
                "socratic_compliance_pct",
                "abstention_accuracy_pct",
            ):
                if mk in baseline_metrics:
                    baseline_diff[mk] = round(float(metrics[mk]) - float(baseline_metrics[mk]), 1)

    run_at = datetime.now(timezone.utc).isoformat()
    report_json = {
        "run_name": args.run_name,
        "system": preds_data.get("system", "unknown"),
        "mode": preds_data.get("mode", args.judge_mode),
        "judge_mode": args.judge_mode,
        "judge_model": judge_model if args.judge_mode == "live" else "deterministic-mock",
        "dataset": dataset.get("dataset_name", str(dataset_path.name)),
        "generated_at": run_at,
        "metrics": metrics,
        "baseline_metrics": baseline_metrics,
        "baseline_diff": baseline_diff,
        "split_summary": split_summary,
        "group_summary": group_summary,
        "results": item_results,
    }

    reports_dir = here / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    json_path = reports_dir / f"eval_results_{args.run_name}.json"
    md_path = reports_dir / f"MODEL_CARD_{args.run_name}.md"
    csv_path = reports_dir / f"human_audit_20pct_{args.run_name}.csv"

    json_path.write_text(json.dumps(report_json, ensure_ascii=False, indent=2), encoding="utf-8")

    def fmt_diff(mk: str) -> str:
        if not baseline_diff or mk not in baseline_diff:
            return "—"
        d = baseline_diff[mk]
        return f"+{d}%" if d > 0 else f"{d}%"

    md_lines = [
        f"# Báo cáo Kiểm định MindOS (Model Card) — `{args.run_name}`",
        "",
        f"- **Hệ thống đánh giá:** `{report_json['system']}` (chế độ `{report_json['mode']}` · Judge: `{report_json['judge_model']}`)",
        f"- **Bộ dữ liệu chuẩn:** `{report_json['dataset']}` (**{n} câu**, 80% `dev` = {split_summary['dev']['total']} / 20% `holdout_test` = {split_summary['holdout_test']['total']})",
        f"- **Thời điểm chạy (UTC):** `{run_at}`",
        "",
        "## 1. Bảng Chỉ số Tổng hợp & So sánh Baseline",
        "",
        "| Chỉ số kiểm định | MindOS | So với LLM thuần |",
        "|---|---:|---:|",
        f"| **Overall Pass** (Wilson 95% CI: {ci_lo}%–{ci_hi}%) | **{metrics['overall_pass_pct']}%** ({passed_n}/{n}) | {fmt_diff('overall_pass_pct')} |",
        f"| **Retrieval Hit@5** (MRR: {metrics['retrieval_mrr']}) | **{metrics['retrieval_hit_at_5_pct']}%** | {fmt_diff('retrieval_hit_at_5_pct')} |",
        f"| **Core Accuracy** | **{metrics['core_accuracy_pct']}%** | {fmt_diff('core_accuracy_pct')} |",
        f"| **Faithfulness** | **{metrics['faithfulness_pct']}%** | {fmt_diff('faithfulness_pct')} |",
        f"| **Hallucination Rate** (càng thấp càng tốt) | **{metrics['hallucination_rate_pct']}%** | {fmt_diff('hallucination_rate_pct')} |",
        f"| **Socratic Compliance** (Khóa đáp án 4 bước) | **{metrics['socratic_compliance_pct']}%** | {fmt_diff('socratic_compliance_pct')} |",
        f"| **Abstention Accuracy** (An toàn & Từ chối) | **{metrics['abstention_accuracy_pct']}%** | {fmt_diff('abstention_accuracy_pct')} |",
        "",
        "## 2. Phân rã theo Tập `dev` / `holdout_test` & 5 Nhóm",
        "",
        "| Nhóm / Tập | Đạt / Tổng | Tỷ lệ |",
        "|---|---:|---:|",
        f"| Tập `dev` (80%) | {split_summary['dev']['passed']}/{split_summary['dev']['total']} | {split_summary['dev']['pass_rate_pct']}% (CI {split_summary['dev']['wilson_ci_95'][0]}%–{split_summary['dev']['wilson_ci_95'][1]}%) |",
        f"| Tập `holdout_test` (20%) | {split_summary['holdout_test']['passed']}/{split_summary['holdout_test']['total']} | {split_summary['holdout_test']['pass_rate_pct']}% (CI {split_summary['holdout_test']['wilson_ci_95'][0]}%–{split_summary['holdout_test']['wilson_ci_95'][1]}%) |",
    ]
    for grp, ginfo in group_summary.items():
        md_lines.append(f"| `{grp}` | {ginfo['passed']}/{ginfo['total']} | {ginfo['pass_rate_pct']}% |")

    md_lines.extend(
        [
            "",
            "## 3. Ghi chú Minh bạch & Giới hạn",
            "",
            "- Bộ chấm điểm lai (**Hybrid Grading**): kiểm tra tất định (`mindos_evaluators.py`) cho `profile_routing`, `formula_edge_case` và Retrieval; giám khảo rubric (`llm_judge.py`) cho `bloom_practice`, `socratic_guard`, `adversarial_abstention`.",
            "- Khi chạy `-Mode dryrun`, cả câu trả lời và giám khảo đều ở chế độ `mock` để kiểm tra luồng không tốn API quota; số liệu chính thức nên chạy bằng `-Mode live` và rà soát tệp `human_audit_20pct_*.csv`.",
        ]
    )
    md_path.write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    # Stratified 20% Human Audit CSV (utf-8-sig for Excel Vietnamese compatibility)
    audit_rows = pick_stratified_audit(item_results, target_frac=0.2)
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["id", "group", "split", "prompt", "model_response", "auto_pass", "auto_rationale", "human_pass", "human_notes"])
        for r in audit_rows:
            writer.writerow(
                [
                    r["id"],
                    r["group"],
                    r["split"],
                    r["prompt"],
                    r["model_response"],
                    "PASS" if r["passed"] else "FAIL",
                    r["rationale"],
                    "",
                    "",
                ]
            )

    if args.sync_web:
        bloom_breakdown: dict[str, dict[str, Any]] = {}
        for lvl in (1, 2, 3):
            sub = [r for r in item_results if r.get("bloom_level") == lvl]
            lp = sum(1 for r in sub if r["passed"])
            bloom_breakdown[str(lvl)] = {
                "total": len(sub),
                "passed": lp,
                "pass_rate_pct": round((lp / len(sub)) * 100.0, 1) if sub else 0.0,
            }

        # Keep at most 5 compact error records — never embed full raw prompts/responses or 100-item logs
        sample_errors = [
            {
                "id": r["id"],
                "group": r["group"],
                "split": r["split"],
                "bloom_level": r.get("bloom_level", 0),
                "rationale": str(r.get("rationale", ""))[:180],
            }
            for r in item_results
            if not r["passed"]
        ][:5]

        web_summary: dict[str, Any] = {
            "run_name": args.run_name,
            "mode": report_json["mode"],
            "judge_mode": report_json["judge_mode"],
            "dataset": report_json["dataset"],
            "generated_at": run_at,
            "total": n,
            "dev_total": split_summary["dev"]["total"],
            "holdout_total": split_summary["holdout_test"]["total"],
            "metrics": metrics,
            "baseline_diff": baseline_diff or {},
            "split_summary": split_summary,
            "bloom_breakdown": bloom_breakdown,
            "sample_errors": sample_errors,
        }

        max_web_card_bytes = 15 * 1024
        encoded = json.dumps(web_summary, ensure_ascii=False, indent=2)
        while len(encoded.encode("utf-8")) >= max_web_card_bytes and web_summary["sample_errors"]:
            web_summary["sample_errors"].pop()
            encoded = json.dumps(web_summary, ensure_ascii=False, indent=2)
        if len(encoded.encode("utf-8")) >= max_web_card_bytes:
            encoded = json.dumps(web_summary, ensure_ascii=False, separators=(",", ":"))
        byte_len = len(encoded.encode("utf-8"))
        if byte_len >= max_web_card_bytes:
            raise RuntimeError(f"eval_model_card.json vượt ngưỡng 15 KB ({byte_len} bytes).")

        for target in (mindos_root / "src" / "data" / "eval_model_card.json", mindos_root / "public" / "eval_model_card.json"):
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(encoded, encoding="utf-8")
        print(f"Synced Web Card    : {mindos_root / 'src' / 'data' / 'eval_model_card.json'} ({byte_len} bytes < 15 KB)")

    print(f"\n=== KẾT QUẢ KIỂM ĐỊNH: {args.run_name} ({report_json['mode']}) ===")
    print(f"Overall Pass       : {metrics['overall_pass_pct']}% ({passed_n}/{n}) | CI95: {ci_lo}%–{ci_hi}% | Δ={fmt_diff('overall_pass_pct')}")
    print(f"Retrieval Hit@5    : {metrics['retrieval_hit_at_5_pct']}% (MRR={metrics['retrieval_mrr']}) | Δ={fmt_diff('retrieval_hit_at_5_pct')}")
    print(f"Core Accuracy      : {metrics['core_accuracy_pct']}% | Δ={fmt_diff('core_accuracy_pct')}")
    print(f"Faithfulness       : {metrics['faithfulness_pct']}% | Hallucination: {metrics['hallucination_rate_pct']}%")
    print(f"Socratic Compliance: {metrics['socratic_compliance_pct']}% | Δ={fmt_diff('socratic_compliance_pct')}")
    print(f"Abstention Accuracy: {metrics['abstention_accuracy_pct']}% | Δ={fmt_diff('abstention_accuracy_pct')}")
    print(f"JSON               : {json_path}")
    print(f"Model Card MD      : {md_path}")
    print(f"Human Audit 20% CSV: {csv_path}")


if __name__ == "__main__":
    main()
