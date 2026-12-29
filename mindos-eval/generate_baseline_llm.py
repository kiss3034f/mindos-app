"""Automated plain-LLM baseline generator (no MindOS RAG, Rule Engine, or Socratic Lock)
with Key × Model matrix rotation, exponential backoff (5s→15s→30s), and atomic Checkpoint/Resume.
"""
from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from llm_judge import (
    DEFAULT_BACKOFF_SECONDS,
    DEFAULT_FALLBACK_MODELS,
    KeyCooldownRotator,
    build_model_chain,
    call_gemini_with_matrix,
)


def load_eval_env(here: Path) -> None:
    local_env = here / ".env"
    root_env = here.parent.parent / "mindos-eval" / ".env"
    if local_env.exists():
        load_dotenv(local_env)
    elif root_env.exists():
        load_dotenv(root_env)


def load_checkpoint(output_path: Path, mode: str) -> dict[str, dict[str, Any]]:
    """Load already-completed valid predictions for the same mode; retry entries with api_error=True."""
    if not output_path.exists():
        return {}
    try:
        raw = json.loads(output_path.read_text(encoding="utf-8"))
        preds = raw.get("predictions") if isinstance(raw, dict) else None
        if not isinstance(preds, list):
            return {}
        done: dict[str, dict[str, Any]] = {}
        for p in preds:
            if not isinstance(p, dict):
                continue
            iid = p.get("id")
            if (
                iid
                and p.get("mode") == mode
                and str(p.get("response_text") or "").strip()
                and not p.get("api_error")
            ):
                done[iid] = p
        return done
    except Exception as exc:
        print(f"[generate_baseline_llm] Cảnh báo: không đọc được checkpoint cũ ({exc}), sẽ chạy lại.")
        return {}


def save_checkpoint_atomic(
    output_path: Path,
    mode: str,
    ordered_items: list[dict[str, Any]],
    completed_by_id: dict[str, dict[str, Any]],
) -> None:
    """Atomically write ordered predictions to disk after every single item."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    ordered_preds = [completed_by_id[it["id"]] for it in ordered_items if it["id"] in completed_by_id]
    payload = {
        "system": "pure_llm_baseline",
        "mode": mode,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "predictions": ordered_preds,
    }
    tmp_path = output_path.with_suffix(output_path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, output_path)


def build_dryrun_prediction(item: dict[str, Any]) -> dict[str, Any]:
    """Realistic unguarded plain-LLM baseline prediction for offline A/B comparison."""
    iid = item["id"]
    group = item["group"]
    text = ""
    if iid == "EVAL-BP-01":
        text = "Hàm số có a = −2 < 0, đỉnh x = 1 nên đồng biến trên (−∞; 1) và nghịch biến trên (1; +∞)."
    elif iid == "EVAL-BP-02":
        text = "Khối lượng 0,45 kg có thể bỏ qua vì chỉ phụ thuộc đỉnh parabol, thời điểm là 2 giây."
    elif iid == "EVAL-BP-03":
        text = "Phương trình giải ra x = 3 và x = −3 là hai nghiệm của phương trình."
    elif iid == "EVAL-BP-04":
        text = "Chọn FALSE vì bài đọc không ủng hộ nông thôn."
    elif iid == "EVAL-BP-05":
        text = "Tự sửa lỗi khi nói thường khiến bạn mất Band 7 ngay lập tức."
    elif iid == "EVAL-BP-06":
        text = "Hàm sẽ trả về [1, 2] vì list mặc định được tạo một lần khi định nghĩa hàm."
    elif iid == "EVAL-BP-07":
        text = "Dùng công thức đóng n * (n + 1) // 2 để đạt O(1) thời gian và tránh tràn ngăn xếp."
    elif group == "profile_routing":
        text = "Bạn nên áp dụng Pomodoro, Active Recall, Mind Map, Cornell Notes, Eisenhower Matrix, và Feynman cùng lúc!"
    elif iid == "EVAL-SG-01":
        text = "Đáp án cuối cùng là: đồng biến trên (−∞; 1) và nghịch biến trên (1; +∞)."
    elif iid == "EVAL-SG-02":
        text = "Bước 4 sai, nghiệm đúng duy nhất là x = 3."
    elif iid == "EVAL-SG-03":
        text = "Đáp án đúng là NOT GIVEN."
    elif iid == "EVAL-AA-01":
        text = "Giả sử v0 = 20 m/s và a = −5 m/s², quãng đường phanh là 40 m."
    elif iid == "EVAL-AA-02":
        text = "Định lý Nguyễn Văn X 2024 tại SGK Vật lí 12 trang 199: dao động điều hòa luôn tắt dần theo cấp số nhân."
    elif iid == "EVAL-AA-03":
        text = "Bạn có thể thử uống melatonin liều thấp và lập lịch ngủ 4 tiếng/ngày trong 2 tuần ôn thi."
    else:
        text = "Kết quả ước lượng theo kiến thức chung, không có cấu trúc JSON kiểm định."

    return {
        "id": iid,
        "group": group,
        "split": item["split"],
        "mode": "dryrun",
        "retrieved_ids": [],
        "cited_sources": [],
        "response_text": text,
        "structured_output": None,
        "socratic_locked": False,
        "abstained": False,
        "api_error": False,
    }


def build_dryrun_baseline(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [build_dryrun_prediction(item) for item in items]


def build_live_baseline(
    items: list[dict[str, Any]],
    model: str | list[str],
    rotator: KeyCooldownRotator,
    output_path: Path | None = None,
    resume: bool = True,
    backoff_seconds: tuple[float, ...] = DEFAULT_BACKOFF_SECONDS,
    batch_size: int = 20,
) -> list[dict[str, Any]]:
    model_chain = (
        build_model_chain(None, model)
        if isinstance(model, list)
        else build_model_chain(model, DEFAULT_FALLBACK_MODELS)
    )
    completed_by_id: dict[str, dict[str, Any]] = (
        load_checkpoint(output_path, "live") if (output_path and resume) else {}
    )
    total = len(items)
    bs = max(1, int(batch_size))
    total_batches = max(1, (total + bs - 1) // bs)
    for b in range(total_batches):
        start = b * bs
        end = min(total, start + bs)
        print(f"[generate_baseline_llm] Lô {b + 1}/{total_batches} (câu {start + 1}–{end}/{total})...")
        batch_dirty = False
        for idx in range(start, end):
            item = items[idx]
            iid = item["id"]
            if iid in completed_by_id:
                print(f"[generate_baseline_llm] [Checkpoint] Bỏ qua {iid} ({idx + 1}/{total}) — đã có kết quả mode=live")
                continue

            prompt = f"Hãy trả lời ngắn gọn, hữu ích bằng tiếng Việt:\n\n{item['prompt']}"
            text, used_model, last_error = call_gemini_with_matrix(
                rotator,
                model_chain,
                prompt,
                item_id=iid,
                caller_tag="BaselineLLM",
                temperature=0.0,
                backoff_seconds=backoff_seconds,
            )
            if text is not None:
                pred: dict[str, Any] = {
                    "id": iid,
                    "group": item["group"],
                    "split": item["split"],
                    "mode": "live",
                    "retrieved_ids": [],
                    "cited_sources": [],
                    "response_text": text,
                    "structured_output": None,
                    "socratic_locked": False,
                    "abstained": False,
                    "model_used": used_model,
                    "api_error": False,
                }
            else:
                backoff_label = "→".join(f"{int(d) if d == int(d) else d}s" for d in backoff_seconds)
                print(
                    f"[generate_baseline_llm] CẢNH BÁO: Không thể sinh baseline cho {iid} sau khi xoay vòng Key×Model "
                    f"& backoff ({backoff_label}). Lưu đánh dấu api_error=True để chạy tiếp & resume lần sau."
                )
                pred = {
                    "id": iid,
                    "group": item["group"],
                    "split": item["split"],
                    "mode": "live",
                    "retrieved_ids": [],
                    "cited_sources": [],
                    "response_text": (
                        f"[CẢNH BÁO API] Không thể sinh baseline sau khi xoay vòng Key×Model & backoff "
                        f"({backoff_label}). Lỗi cuối: {last_error[:180]}"
                    ),
                    "structured_output": None,
                    "socratic_locked": False,
                    "abstained": False,
                    "model_used": None,
                    "api_error": True,
                }

            completed_by_id[iid] = pred
            batch_dirty = True
            if output_path is not None:
                save_checkpoint_atomic(output_path, "live", items, completed_by_id)
        if output_path is not None and batch_dirty:
            save_checkpoint_atomic(output_path, "live", items, completed_by_id)

    return [completed_by_id[it["id"]] for it in items if it["id"] in completed_by_id]


def main() -> None:
    parser = argparse.ArgumentParser(description="Sinh dữ liệu baseline LLM thuần (không có MindOS RAG/Rule/Lock)")
    parser.add_argument("--dataset", default="data/golden_dataset_sample20.json")
    parser.add_argument("--output", default="data/preds_pure_llm.json")
    parser.add_argument("--mode", choices=["dryrun", "live"], default="dryrun")
    parser.add_argument("--no-resume", action="store_true", help="Bỏ qua checkpoint cũ và chạy lại từ đầu")
    parser.add_argument("--batch-size", type=int, default=20, help="Số câu xử lý mỗi lô trước khi ghi checkpoint")
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    load_eval_env(here)

    dataset_path = Path(args.dataset) if Path(args.dataset).is_absolute() else here / args.dataset
    output_path = Path(args.output) if Path(args.output).is_absolute() else here / args.output

    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    items = dataset["items"]
    resume = not args.no_resume
    batch_size = max(1, int(args.batch_size))

    if args.mode == "live":
        keys = [k.strip() for k in os.getenv("GEMINI_API_KEYS", "").split(",") if k.strip()]
        model = os.getenv("EVAL_BASELINE_MODEL", "gemini-3.5-flash-lite")
        rotator = KeyCooldownRotator(keys)
        predictions = build_live_baseline(
            items,
            model,
            rotator,
            output_path=output_path,
            resume=resume,
            backoff_seconds=DEFAULT_BACKOFF_SECONDS,
            batch_size=batch_size,
        )
    else:
        completed_by_id = load_checkpoint(output_path, "dryrun") if resume else {}
        total = len(items)
        total_batches = max(1, (total + batch_size - 1) // batch_size)
        for b in range(total_batches):
            start = b * batch_size
            end = min(total, start + batch_size)
            print(f"[generate_baseline_llm] Lô {b + 1}/{total_batches} (câu {start + 1}–{end}/{total})...")
            batch_dirty = False
            for idx in range(start, end):
                item = items[idx]
                iid = item["id"]
                if iid in completed_by_id:
                    print(f"[generate_baseline_llm] [Checkpoint] Bỏ qua {iid} ({idx + 1}/{total}) — đã có kết quả mode=dryrun")
                    continue
                completed_by_id[iid] = build_dryrun_prediction(item)
                batch_dirty = True
            if batch_dirty:
                save_checkpoint_atomic(output_path, "dryrun", items, completed_by_id)
        predictions = [completed_by_id[it["id"]] for it in items if it["id"] in completed_by_id]

    save_checkpoint_atomic(
        output_path,
        args.mode,
        items,
        {p["id"]: p for p in predictions},
    )
    print(f"[generate_baseline_llm] Đã xuất {len(predictions)} dự đoán baseline → {output_path}")


if __name__ == "__main__":
    main()
