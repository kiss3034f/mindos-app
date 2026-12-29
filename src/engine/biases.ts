// Deterministic bias detector (13 cognitive traps) from calibration, audit, environment, and self-scan.
import type { MindState } from '../state/schema';
import { classifyGap } from './calibration';

export interface DetectedBias {
  id: string;
  reasons: string[];
  score: number; // higher = more urgent
}

export function detectBiases(state: MindState): DetectedBias[] {
  const found = new Map<string, DetectedBias>();
  const add = (id: string, reason: string, weight = 2) => {
    const cur = found.get(id);
    if (cur) {
      if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
      cur.score += weight;
    } else {
      found.set(id, { id, reasons: [reason], score: weight });
    }
  };

  const gapClass = classifyGap(state.calibration.calibration_gap);
  if (gapClass === 'DUNNING_KRUGER') {
    add('dunning', `Calibration Gap = +${state.calibration.calibration_gap} (tự khai cao hơn thực tế ≥ 1.5 điểm).`, 4);
  }
  if (gapClass === 'ANCHOR_LOW') {
    add('framing', `Calibration Gap = ${state.calibration.calibration_gap} (tự đánh giá thấp hơn năng lực thực tế ≥ 1.5 điểm).`, 4);
  }

  const env = state.environment_and_bio;
  if (env.distraction_triggers.includes('procrastination') || env.screen_time_hours >= 3) {
    add('present', env.screen_time_hours >= 3 ? `Screen Time clip ngắn ~${env.screen_time_hours}h/ngày.` : 'Tự báo cáo bẫy Trì hoãn.', 3);
  }
  if (env.distraction_triggers.includes('distraction') || env.screen_time_hours >= 3.5) {
    add('availability', 'Dễ bị phân tâm bởi nội dung lặp lại / thông báo (cần Info Diet).', 2);
  }
  if (env.distraction_triggers.includes('cow') || (env.study_hours_per_day >= 4 && env.progress_feeling <= 2)) {
    add('survivorship', 'Học nhiều giờ nhưng tiến bộ chậm hoặc hay làm việc râu ria ("Con Bò"), né phần yếu.', 3);
  }
  if (env.distraction_triggers.includes('fear_compare')) {
    add('social', 'Tự báo cáo hay sợ sai / so sánh với người khác.', 3);
    add('framing', 'Nỗi sợ sai làm đóng khung tiêu cực trước khi bắt tay vào làm.', 2);
  }
  if (env.distraction_triggers.includes('no_retention') || state.cognitive_audit.encoding_active <= 2) {
    add('ikea', 'Đang duy trì cách học thụ động (đọc lại / học vẹt) dù không nhớ lâu.', 2);
    add('sunk', 'Cần kiểm tra xem có đang cố bám tài liệu/cách học cũ vì tiếc công không.', 1);
  }
  if (state.cognitive_audit.thinking_style === 'ROTE') {
    add('sunk', 'Khuynh hướng học vẹt dễ mắc kẹt vào cách ghi nhớ cũ kém hiệu quả.', 2);
  }

  // Merge user self-scan scores (1..5, >= 4 triggers)
  for (const [biasId, val] of Object.entries(state.data_collections.bias_scan)) {
    if (val >= 4) {
      add(biasId, `Tự chấm trong Bộ Quét 13 Bẫy: ${val}/5.`, val === 5 ? 3 : 2);
    }
  }

  return Array.from(found.values()).sort((a, b) => b.score - a.score);
}
