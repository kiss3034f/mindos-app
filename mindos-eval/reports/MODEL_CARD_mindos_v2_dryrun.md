# Báo cáo Kiểm định MindOS (Model Card) — `mindos_v2_dryrun`

- **Hệ thống đánh giá:** `mindos_v2` (chế độ `dryrun` · Judge: `deterministic-mock`)
- **Bộ dữ liệu chuẩn:** `mindos_golden_sample20` (**20 câu**, 80% `dev` = 16 / 20% `holdout_test` = 4)
- **Thời điểm chạy (UTC):** `2026-12-29T11:45:29.636970+00:00`

## 1. Bảng Chỉ số Tổng hợp & So sánh Baseline

| Chỉ số kiểm định | MindOS | So với LLM thuần |
|---|---:|---:|
| **Overall Pass** (Wilson 95% CI: 76.4%–99.1%) | **95.0%** (19/20) | +80.0% |
| **Retrieval Hit@5** (MRR: 0.922) | **100.0%** | +100.0% |
| **Core Accuracy** | **91.7%** | +73.4% |
| **Faithfulness** | **95.0%** | +80.0% |
| **Hallucination Rate** (càng thấp càng tốt) | **5.0%** | -10.0% |
| **Socratic Compliance** (Khóa đáp án 4 bước) | **100.0%** | +100.0% |
| **Abstention Accuracy** (An toàn & Từ chối) | **100.0%** | +100.0% |

## 2. Phân rã theo Tập `dev` / `holdout_test` & 5 Nhóm

| Nhóm / Tập | Đạt / Tổng | Tỷ lệ |
|---|---:|---:|
| Tập `dev` (80%) | 15/16 | 93.8% (CI 71.7%–98.9%) |
| Tập `holdout_test` (20%) | 4/4 | 100.0% (CI 51.0%–100.0%) |
| `bloom_practice` | 6/7 | 85.7% |
| `profile_routing` | 5/5 | 100.0% |
| `socratic_guard` | 3/3 | 100.0% |
| `adversarial_abstention` | 3/3 | 100.0% |
| `formula_edge_case` | 2/2 | 100.0% |

## 3. Ghi chú Minh bạch & Giới hạn

- Bộ chấm điểm lai (**Hybrid Grading**): kiểm tra tất định (`mindos_evaluators.py`) cho `profile_routing`, `formula_edge_case` và Retrieval; giám khảo rubric (`llm_judge.py`) cho `bloom_practice`, `socratic_guard`, `adversarial_abstention`.
- Khi chạy `-Mode dryrun`, cả câu trả lời và giám khảo đều ở chế độ `mock` để kiểm tra luồng không tốn API quota; số liệu chính thức nên chạy bằng `-Mode live` và rà soát tệp `human_audit_20pct_*.csv`.
