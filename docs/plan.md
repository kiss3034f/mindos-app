# MindOS Implementation Plan

> Lập theo skill `writing-plans`. Thực thi kiểu **Native** (một phiên, TDD cho lớp Rule Engine, kiểm thử trình duyệt bằng Playwright trước bàn giao).

**Goal:** SPA "MindOS — Hệ điều hành Tư duy Học tập Cá nhân hóa" chạy 100% client-side, mở được bằng file đơn `dist/index.html`.

**Architecture:** Tách cứng 2 lớp: `src/engine/*` (Rule Engine xác định — hàm thuần, có unit test Vitest) và `src/ui/*` (React). Trạng thái là một object theo Schema JSON chuẩn, lưu `localStorage` key `mindos.v1`, có Export/Import/Xóa. Ngân hàng câu hỏi `src/data/questions-*.ts` theo contract `src/data/types.ts`.

**Tech Stack:** Vite 6 + React 18 + TypeScript 5 + Tailwind 3.4 + Vitest 3 + vite-plugin-singlefile; font tự host `@fontsource/be-vietnam-pro` (có subset tiếng Việt, chạy offline).

## Global Constraints
- Không backend, không telemetry. Không hỏi SĐT/địa chỉ/CCCD.
- Nền trắng, chữ đen/xám than (tương phản ≥ 7:1 cho thân chữ); hỗ trợ cỡ chữ 90–130% và tắt chuyển động.
- Thanh minh bạch AI cố định trên mọi màn phân tích/lời giải.
- Khóa đáp án 4 bước trong luyện tập: Khóa dữ kiện → Trả lời thử (bắt buộc) → Feynman/Chavruta → Câu biến thể vào lịch Ebbinghaus.
- Kiểm chứng định kỳ chỉ rút từ `holdout_test`.
- Lean cap Dashboard: 1 Core Strategy + ≤2 Execution Techniques + 1 Bio-Fix.

## Engine modules (interfaces)
| File | Hàm chính |
|---|---|
| `engine/sleep.ts` | `bedtimesForWake(wake, cycles[])`, `wakeTimesForBed(bed)`, `siestaPlan(start)` — chu kỳ 90p + 15p vào giấc; siesta 26p (≤45p) trong 12:00–14:00 |
| `engine/water.ts` | `galpin(weightKg)` → `{ mlPer20Min: 2W, dailyMl: clamp(W·35, 2500, 3000) }` |
| `engine/opportunity.ts` | `opportunityCost({hoursWasted, targetHourlyIncome, age, lifeExpectancy})` |
| `engine/calibration.ts` | `scoreDiagnostic(answers)`, `normalizeSelfScore(track, score)`, `calibrationGap(self10, actual10)` |
| `engine/srs.ts` | `REVIEW_OFFSETS_DAYS=[1,3,7,30]`, `createCard`, `reviewCard(card, recalled, now)`, `dueCards` |
| `engine/rules.ts` | `buildPlaybook(state)` → `{core, techniques≤2, bioFix, why[], biases[]}` |
| `engine/biases.ts` | `detectBiases(state)` — 13 bẫy |
| `engine/validate.ts` | validate giờ ngủ/thang điểm, `dedupeKey` chống trùng |
| `engine/schedule.ts` | `buildTimeBlocks(slots, playbook)` — việc nặng vào slot dài giờ vàng, ôn thẻ vào slot vụn |
| `engine/filter.ts` | `filterLoad(minutesSinceBreak, sessionMinutes)` — Hiệu ứng Máy lọc nước |

## Design tokens (frontend-design + ui-ux-pro-max, áp dụng thủ công vì máy không có Python)
- **Màu:** Giấy `#FFFFFF`, Mực `#1A1A1A`, Than `#4A4A4A`, Kẻ `#D9D9D9`, Mực xanh coban (tương tác) `#1D3FBF`, Đúng `#1B6E3F`, Sai `#A4221B`, Cảnh báo `#7A5200`.
- **Chữ:** Be Vietnam Pro (thiết kế cho tiếng Việt) cho toàn bộ; tiêu đề dùng trọng lượng 700 khoảng chữ âm nhẹ; thân 16px/1.6, dòng ≤ 72 ký tự.
- **Bố cục:** Rail trái 6 không gian (desktop) / thanh tab cuộn ngang (mobile). Điểm nhấn duy nhất: **"Ngăn xếp 4 tầng"** trên Tab 1 — 4 tầng xếp chồng như hệ điều hành, mỗi tầng hiện phần kê đơn đang chạy.
- **Nguyên tắc:** không thẻ bo tròn đồng loạt; phân cấp bằng đường kẻ trái và khoảng trắng; số thứ tự chỉ dùng cho nội dung thật sự tuần tự (4 bước, 4 tầng, 5 bước sáng/tối).

## Review Focus
1. Giờ ngủ qua nửa đêm (đi ngủ 23:30, dậy 06:00) phải tính đúng thời lượng.
2. Nhập JSON hỏng / sai schema → báo lỗi rõ, không phá dữ liệu cũ.
3. Thêm trùng thẻ/lỗi sai (khác hoa thường, khoảng trắng) → bị chặn.
4. Hết câu holdout chưa làm → vẫn cho làm lại, ghi lịch sử theo lần.
5. Cân nặng 0/âm/quá lớn → máy tính nước từ chối với thông báo.
