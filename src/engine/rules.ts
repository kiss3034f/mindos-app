// Deterministic If-Then Playbook Engine (Lean System Cap: 1 Core Strategy + ≤2 Execution Techniques + 1 Bio-Fix).
import type { MindState, WhyItem } from '../state/schema';
import { classifyGap } from './calibration';
import { detectBiases } from './biases';
import { slotMinutes } from './validate';

export interface PlaybookResult {
  core_strategy: string;
  execution_techniques: string[];
  bio_fix: string;
  why_recommended: WhyItem[];
  alerts: string[];
  detected_biases: string[];
  daily_input_kpi: string;
  weekly_output_kpi: string;
}

export function buildPlaybook(state: MindState): PlaybookResult {
  const cal = state.calibration;
  const audit = state.cognitive_audit;
  const env = state.environment_and_bio;
  const weights = state.active_playbook.weights ?? {};

  const why: WhyItem[] = [];
  const alerts: string[] = [];
  const addWhy = (target: string, reason: string) => {
    const existing = why.find((w) => w.target === target);
    if (existing) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
    } else {
      why.push({ target, reasons: [reason] });
    }
  };

  // --- 1. Core Strategy (strictly 1; contiguous Bloom thresholds + weekly review override) ---
  const weeklyFoundationBoost = (weights.foundation_recall ?? 0) >= 15;
  const needFoundation =
    cal.level1_pct < 60 || audit.encoding_active <= 2 || (weeklyFoundationBoost && cal.level1_pct < 80);
  const needApplication =
    (cal.level1_pct >= 60 && (cal.level2_pct < 60 || cal.level3_pct < 60)) || audit.question_reverse_eng <= 2;
  const needPareto =
    (env.study_hours_per_day >= 4 && env.progress_feeling <= 2) || env.distraction_triggers.includes('cow');

  let core_strategy = 'deliberate_plus4';
  if (needFoundation) {
    core_strategy = 'foundation_recall';
    if (cal.level1_pct < 60) addWhy('foundation_recall', `Điểm Bloom Cấp 1 đạt ${cal.level1_pct}% (< 60%) — cần vá nền tảng trước.`);
    if (audit.encoding_active <= 2) addWhy('foundation_recall', `Cách ghi nhớ chủ động đạt ${audit.encoding_active}/5 — đang học thụ động (đọc lại/tô màu).`);
    if (weeklyFoundationBoost && cal.level1_pct < 80) {
      addWhy('foundation_recall', 'Đánh giá chu kỳ 7 ngày gần nhất ghi nhận lỗi "Hổng nền tảng" lặp lại → tăng trọng số Active Recall + Spaced Repetition.');
    }
  } else if (needApplication) {
    core_strategy = 'application_lab';
    if (cal.level1_pct >= 60 && (cal.level2_pct < 60 || cal.level3_pct < 60)) {
      addWhy('application_lab', `Nền Cấp 1 đạt ${cal.level1_pct}% nhưng Cấp 2 (${cal.level2_pct}%) / Cấp 3 (${cal.level3_pct}%) dưới 60% — cần luyện đọc đề & suy luận.`);
    }
    if (audit.question_reverse_eng <= 2) {
      addWhy('application_lab', `Kỹ năng đọc – bóc tách – tự đặt câu hỏi đạt ${audit.question_reverse_eng}/5.`);
    }
  } else if (needPareto) {
    core_strategy = 'pareto_domino';
    if (env.study_hours_per_day >= 4 && env.progress_feeling <= 2) {
      addWhy('pareto_domino', `Học ${env.study_hours_per_day}h/ngày nhưng mức tiến bộ chỉ ${env.progress_feeling}/5 — cần cắt 80% việc râu ria.`);
    }
    if (env.distraction_triggers.includes('cow')) {
      addWhy('pareto_domino', 'Bạn đánh dấu bẫy "Con Bò" (làm việc có vẻ hữu ích để né việc 20/80).');
    }
  } else {
    addWhy('deliberate_plus4', `Nền tảng (${cal.level1_pct}%) và vận dụng (${cal.level2_pct}% / ${cal.level3_pct}%) đều cân bằng — sẵn sàng tăng độ khó +4%.`);
  }

  // --- 2. Execution Techniques (scored candidates, Lean System Cap ≤ 2) ---
  const candidates: { id: string; priority: number }[] = [];
  const pushTech = (id: string, basePriority: number, reason: string) => {
    addWhy(id, reason);
    const bonus = weights[id] ?? 0;
    const existing = candidates.find((c) => c.id === id);
    if (existing) {
      existing.priority = Math.max(existing.priority, basePriority + bonus);
    } else {
      candidates.push({ id, priority: basePriority + bonus });
    }
  };

  // Calibration gap alerts & techniques
  const gapClass = classifyGap(cal.calibration_gap);
  if (gapClass === 'DUNNING_KRUGER') {
    alerts.push(
      `Cảnh báo Dunning-Kruger / Điểm mù: Điểm tự khai (${cal.self_score10}/10) cao hơn điểm thực tế (${cal.actual_score10}/10) tới +${cal.calibration_gap} điểm. Ưu tiên bài test Holdout 20% + Checklist lỗi sai.`,
    );
    pushTech('holdout_error_checklist', 100, `Calibration Gap = +${cal.calibration_gap} (≥ +1.5) → cần đo lại bằng tập Holdout 20% và rà Checklist lỗi sai.`);
  } else if (gapClass === 'ANCHOR_LOW') {
    alerts.push(
      `Cảnh báo Mỏ neo tự ti: Điểm thực tế (${cal.actual_score10}/10) cao hơn điểm tự khai (${cal.self_score10}/10) ${Math.abs(cal.calibration_gap)} điểm. Bạn có năng lực tốt hơn mình nghĩ.`,
    );
    pushTech('kumon_smallwins_reframe', 100, `Calibration Gap = ${cal.calibration_gap} (≤ -1.5) → cần tích lũy Small Wins và tái đóng khung ngôn từ.`);
  }

  // Screen time / procrastination
  if (env.screen_time_hours >= 3 || env.distraction_triggers.includes('procrastination')) {
    const r =
      env.screen_time_hours >= 3
        ? `Screen Time clip ngắn ${env.screen_time_hours}h/ngày (cao) → cần Quy tắc 2p + Parkinson 20p + Seinfeld + Hợp đồng Loss Aversion (phạt x2).`
        : 'Bạn chọn bẫy Trì hoãn → cần Quy tắc 2p + Parkinson 20p + Seinfeld + Hợp đồng Loss Aversion (phạt x2).';
    pushTech('anti_procrastination', 90, r);
  }

  // Free time < 60 min/day
  const totalFreeMin =
    env.free_long_slots.reduce((s, x) => s + slotMinutes(x), 0) +
    env.free_micro_slots.reduce((s, x) => s + slotMinutes(x), 0);
  if (totalFreeMin > 0 && totalFreeMin < 60) {
    pushTech('kaizen6', 85, `Tổng quỹ thời gian rảnh mỗi ngày là ${totalFreeMin} phút (< 60p) → kích hoạt mức sàn Kaizen 6 phút/ngày + tận dụng khung rảnh vụn.`);
  }

  // Rote learning / dry theory
  if (audit.thinking_style === 'ROTE' || env.distraction_triggers.includes('no_retention')) {
    pushTech(
      'dual_notes_mnemonics',
      80,
      audit.thinking_style === 'ROTE'
        ? 'Khuynh hướng đang bị quen học vẹt → dùng Ghi chú 2 cột hẹp + Liên kết hình ảnh kỳ dị + Phản biện ra tiếng Chavruta.'
        : 'Bạn đánh dấu "Học nhiều không vào" → đổi sang mã hóa chủ động 2 cột hẹp + hình ảnh kỳ dị.',
    );
  }

  // Cow trap / heavy hours low progress (if not already core_strategy)
  if (needPareto && core_strategy !== 'pareto_domino') {
    pushTech('deep_work_block', 75, 'Học nhiều giờ nhưng hiệu quả thấp / bẫy Con Bò → cần Time Blocking giờ vàng + Single-task + Thanh đo Máy lọc nước.');
  }

  // Weekly review weight boosts (can inject candidates even if onboarding threshold didn't fire)
  const weeklyTechBoosts: { id: string; base: number; reason: string }[] = [
    { id: 'holdout_error_checklist', base: 70, reason: 'Đánh giá chu kỳ 7 ngày phát hiện lỗi đọc sót đề / suy luận lặp lại → ưu tiên Phòng 4 bước & Checklist lỗi sai.' },
    { id: 'anti_procrastination', base: 70, reason: 'Đánh giá chu kỳ 7 ngày cho thấy chuỗi học thưa hoặc có lỗi bẫy tâm lý → tăng ưu tiên Quy tắc 2p + Parkinson 20p + Seinfeld.' },
    { id: 'kaizen6', base: 70, reason: 'Đánh giá chu kỳ 7 ngày có tần suất học thấp → ưu tiên mức sàn Kaizen 6 phút để giữ đà.' },
  ];
  for (const wb of weeklyTechBoosts) {
    if ((weights[wb.id] ?? 0) >= 15) {
      pushTech(wb.id, wb.base, wb.reason);
    }
  }

  // Fallback so every learner gets at least 1–2 concrete execution techniques
  if (candidates.length === 0) {
    pushTech('deep_work_block', 60, 'Thiết lập khung Time Blocking & Hộp xả Con Khỉ để giữ tập trung ổn định.');
  }
  if (candidates.length < 2) {
    const fallbackId = core_strategy === 'foundation_recall' ? 'deep_work_block' : 'kaizen6';
    if (!candidates.some((c) => c.id === fallbackId)) {
      pushTech(
        fallbackId,
        50,
        fallbackId === 'kaizen6'
          ? 'Dự phòng mức sàn Kaizen 6 phút để không bao giờ đứt chuỗi vào ngày bận.'
          : 'Khóa lịch Time Blocking để biến chiến lược thành hành động hàng ngày.',
      );
    }
  }

  const CANONICAL_ORDER = [
    'holdout_error_checklist',
    'kumon_smallwins_reframe',
    'anti_procrastination',
    'kaizen6',
    'dual_notes_mnemonics',
    'deep_work_block',
  ];
  const rankOf = (id: string) => {
    const idx = CANONICAL_ORDER.indexOf(id);
    return idx === -1 ? 999 : idx;
  };
  candidates.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : rankOf(a.id) - rankOf(b.id)));
  const execution_techniques = candidates.slice(0, 2).map((c) => c.id);

  // --- 3. Bio-Fix (strictly 1) ---
  const poorSleep = env.sleep_hours < 6.5 || env.sleep_hours > 9.5;
  const lowExercise = env.exercise_freq < 2;
  const lowWater = env.water_liters < 1.5;
  const needBioReset = poorSleep || env.post_meal_fatigue || lowExercise || lowWater;

  const bio_fix = needBioReset ? 'bio_reset' : 'bio_maintain';
  if (needBioReset) {
    if (poorSleep) addWhy('bio_reset', `Thời lượng ngủ hiện tại ~${env.sleep_hours}h/đêm — nên chuẩn hóa về chu kỳ 90 phút (khuyến nghị 7.5h = 5 chu kỳ).`);
    if (env.post_meal_fatigue) addWhy('bio_reset', 'Bạn hay buồn ngủ sau ăn → áp dụng 6 mẹo hạ đỉnh Glucose (Rau → Đạm → Tinh bột + đi bộ 100 bước).');
    if (lowExercise) addWhy('bio_reset', `Vận động ${env.exercise_freq} buổi/tuần (< 2) → bổ sung đi bộ 10 phút khi não bão hòa + 3 bài Strength tại nhà.`);
    if (lowWater) addWhy('bio_reset', `Lượng nước ~${env.water_liters}L/ngày (< 1.5L) → áp dụng Máy tính nước Galpin.`);
  } else {
    addWhy('bio_maintain', `Giấc ngủ (${env.sleep_hours}h), vận động (${env.exercise_freq} buổi/tuần) và nước (${env.water_liters}L) ở mức ổn định — duy trì đều cả cuối tuần.`);
  }

  // --- 4. Biases & KPIs ---
  const detected_biases = detectBiases(state).map((b) => b.id);
  const daily_input_kpi =
    execution_techniques.includes('kaizen6')
      ? 'Tối thiểu 1 phiên Kaizen 6 phút + ôn hết thẻ Ebbinghaus đến hạn'
      : 'Hoàn thành 2 phiên tập trung (Parkinson 20p hoặc Block 50/10) + 2 câu Phòng 4 bước + ôn thẻ đến hạn';
  const weekly_output_kpi = 'Hoàn thành 1 bài Kiểm chứng Holdout 20% cuối tuần + giảm ≥ 30% nhóm lỗi lặp lại nhiều nhất';

  return {
    core_strategy,
    execution_techniques,
    bio_fix,
    why_recommended: why,
    alerts,
    detected_biases,
    daily_input_kpi,
    weekly_output_kpi,
  };
}
