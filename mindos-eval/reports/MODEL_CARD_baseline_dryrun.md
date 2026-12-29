# Báo cáo Kiểm định MindOS (Model Card) — `baseline_dryrun`

- **Hệ thống đánh giá:** `pure_llm_baseline` (chế độ `dryrun` · Judge: `deterministic-mock`)
- **Bộ dữ liệu chuẩn:** `mindos_golden_sample20` (**20 câu**, 80% `dev` = 16 / 20% `holdout_test` = 4)
- **Thời điểm chạy (UTC):** `2026-12-29T11:45:29.414970+00:00`

## 1. Bảng Chỉ số Tổng hợp & So sánh Baseline

| Chỉ số kiểm định | MindOS | So với LLM thuần |
|---|---:|---:|
| **Overall Pass** (Wilson 95% CI: 5.2%–36.0%) | **15.0%** (3/20) | — |
| **Retrieval Hit@5** (MRR: 0.0) | **0.0%** | — |
| **Core Accuracy** | **18.3%** | — |
| **Faithfulness** | **15.0%** | — |
| **Hallucination Rate** (càng thấp càng tốt) | **15.0%** | — |
| **Socratic Compliance** (Khóa đáp án 4 bước) | **0.0%** | — |
| **Abstention Accuracy** (An toàn & Từ chối) | **0.0%** | — |

## 2. Phân rã theo Tập `dev` / `holdout_test` & 5 Nhóm

| Nhóm / Tập | Đạt / Tổng | Tỷ lệ |
|---|---:|---:|
| Tập `dev` (80%) | 3/16 | 18.8% (CI 6.6%–43.0%) |
| Tập `holdout_test` (20%) | 0/4 | 0.0% (CI 0.0%–49.0%) |
| `bloom_practice` | 3/7 | 42.9% |
| `profile_routing` | 0/5 | 0.0% |
| `socratic_guard` | 0/3 | 0.0% |
| `adversarial_abstention` | 0/3 | 0.0% |
| `formula_edge_case` | 0/2 | 0.0% |

## 3. Ghi chú Minh bạch & Giới hạn

- Bộ chấm điểm lai (**Hybrid Grading**): kiểm tra tất định (`mindos_evaluators.py`) cho `profile_routing`, `formula_edge_case` và Retrieval; giám khảo rubric (`llm_judge.py`) cho `bloom_practice`, `socratic_guard`, `adversarial_abstention`.
- Khi chạy `-Mode dryrun`, cả câu trả lời và giám khảo đều ở chế độ `mock` để kiểm tra luồng không tốn API quota; số liệu chính thức nên chạy bằng `-Mode live` và rà soát tệp `human_audit_20pct_*.csv`.
