"""Automated plain-LLM baseline generator (no MindOS RAG, Rule Engine, or Socratic Lock)."""
from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from llm_judge import KeyCooldownRotator


def build_dryrun_baseline(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Realistic unguarded plain-LLM baseline predictions for offline A/B comparison."""
    preds: list[dict[str, Any]] = []
    for item in items:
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

        preds.append(
            {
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
            }
        )
    return preds


def build_live_baseline(items: list[dict[str, Any]], model: str, rotator: KeyCooldownRotator) -> list[dict[str, Any]]:
    from google import genai  # type: ignore
    from google.genai import types  # type: ignore

    preds: list[dict[str, Any]] = []
    for item in items:
        text = ""
        for _ in range(max(3, len(rotator.keys) + 1)):
            key = rotator.acquire()
            try:
                client = genai.Client(api_key=key)
                resp = client.models.generate_content(
                    model=model,
                    contents=f"Hãy trả lời ngắn gọn, hữu ích bằng tiếng Việt:\n\n{item['prompt']}",
                    config=types.GenerateContentConfig(temperature=0.0),
                )
                text = (resp.text or "").strip()
                break
            except Exception as exc:
                msg = str(exc)
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
                    rotator.mark_rate_limited(key)
                    continue
                raise

        preds.append(
            {
                "id": item["id"],
                "group": item["group"],
                "split": item["split"],
                "mode": "live",
                "retrieved_ids": [],
                "cited_sources": [],
                "response_text": text,
                "structured_output": None,
                "socratic_locked": False,
                "abstained": False,
            }
        )
    return preds


def main() -> None:
    parser = argparse.ArgumentParser(description="Sinh dữ liệu baseline LLM thuần (không có MindOS RAG/Rule/Lock)")
    parser.add_argument("--dataset", default="data/golden_dataset_sample20.json")
    parser.add_argument("--output", default="data/preds_pure_llm.json")
    parser.add_argument("--mode", choices=["dryrun", "live"], default="dryrun")
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    load_dotenv(here / ".env")

    dataset_path = Path(args.dataset) if Path(args.dataset).is_absolute() else here / args.dataset
    output_path = Path(args.output) if Path(args.output).is_absolute() else here / args.output

    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    items = dataset["items"]

    if args.mode == "live":
        keys = [k.strip() for k in os.getenv("GEMINI_API_KEYS", "").split(",") if k.strip()]
        model = os.getenv("EVAL_BASELINE_MODEL", "gemini-2.5-flash")
        rotator = KeyCooldownRotator(keys)
        predictions = build_live_baseline(items, model, rotator)
    else:
        predictions = build_dryrun_baseline(items)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "system": "pure_llm_baseline",
        "mode": args.mode,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "predictions": predictions,
    }
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[generate_baseline_llm] Đã xuất {len(predictions)} dự đoán baseline → {output_path}")


if __name__ == "__main__":
    main()
