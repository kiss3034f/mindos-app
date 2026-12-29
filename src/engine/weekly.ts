// Step 5 of the 5-step data pipeline: 7-day cycle review that adjusts playbook weights
// based on root causes in the 20/80 Error Log and Seinfeld streak consistency.
import type { MindState, RootCause, WeeklyReview } from '../state/schema';
import { addDaysISO, todayISO, uid } from './time';
import { buildPlaybook } from './rules';

export function runWeeklyReview(state: MindState, now: Date = new Date()): { review: WeeklyReview; nextState: MindState } {
  const counts: Record<RootCause, number> = {
    foundation: 0,
    misread: 0,
    reasoning: 0,
    bias: 0,
    unclassified: 0,
  };
  for (const e of state.data_collections.error_log_20_80) {
    if (!e.resolved) counts[e.root_cause] += e.occurrences;
  }

  const today = todayISO(now);
  const last7 = new Set<string>();
  for (let i = 0; i < 7; i++) last7.add(addDaysISO(today, -i));
  const streak_days_last7 = state.data_collections.seinfeld_streak_dates.filter((d) => last7.has(d)).length;

  const weight_changes: Record<string, number> = { ...state.active_playbook.weights };
  const summary: string[] = [];

  if (counts.foundation >= 3) {
    weight_changes.foundation_recall = (weight_changes.foundation_recall ?? 0) + 15;
    summary.push(`Lỗi "Hổng nền tảng" (${counts.foundation} lượt) cao → tăng trọng số Active Recall + Spaced Repetition.`);
  }
  if (counts.misread >= 2 || counts.reasoning >= 2) {
    weight_changes.holdout_error_checklist = (weight_changes.holdout_error_checklist ?? 0) + 15;
    summary.push(`Lỗi "Đọc sót đề / Suy luận" (${counts.misread + counts.reasoning} lượt) → tăng ưu tiên Phòng 4 bước & Checklist lỗi sai.`);
  }
  if (counts.bias >= 2 || streak_days_last7 < 4) {
    weight_changes.anti_procrastination = (weight_changes.anti_procrastination ?? 0) + 15;
    summary.push(`Chuỗi 7 ngày đạt ${streak_days_last7}/7 hoặc có lỗi bẫy tâm lý → tăng trọng số Quy tắc 2p + Parkinson 20p + Seinfeld.`);
  }
  if (streak_days_last7 <= 2) {
    weight_changes.kaizen6 = (weight_changes.kaizen6 ?? 0) + 20;
    summary.push('Tần suất học tuần qua thấp (≤ 2 ngày) → kích hoạt ưu tiên mức sàn Kaizen 6 phút để giữ đà.');
  }
  if (summary.length === 0) {
    summary.push(`Chuỗi 7 ngày ổn định (${streak_days_last7}/7), lỗi lặp ở mức kiểm soát — giữ nguyên trọng số hiện tại.`);
  }

  const review: WeeklyReview = {
    id: uid('rev'),
    at: now.toISOString(),
    root_cause_counts: counts,
    streak_days_last7,
    weight_changes,
    summary,
  };

  const tempState: MindState = {
    ...state,
    active_playbook: { ...state.active_playbook, weights: weight_changes, cycle_start: today },
  };
  const pb = buildPlaybook(tempState);

  const nextState: MindState = {
    ...tempState,
    calibration: { ...tempState.calibration, detected_biases: pb.detected_biases },
    active_playbook: {
      ...tempState.active_playbook,
      core_strategy: pb.core_strategy,
      execution_techniques: pb.execution_techniques,
      bio_fix: pb.bio_fix,
      why_recommended: pb.why_recommended,
      alerts: pb.alerts,
      daily_input_kpi: pb.daily_input_kpi,
      weekly_output_kpi: pb.weekly_output_kpi,
      generated_at: now.toISOString(),
    },
    data_collections: {
      ...tempState.data_collections,
      weekly_reviews: [review, ...tempState.data_collections.weekly_reviews].slice(0, 20),
    },
  };

  return { review, nextState };
}
