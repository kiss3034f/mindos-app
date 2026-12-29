// Automatic Time Blocking: maps heavy Domino/Deep-Work tasks into long golden-hour slots
// and light SRS/listening/recall into micro slots (15–30 min).
import type { MindState } from '../state/schema';
import { slotMinutes } from './validate';
import { parseHM } from './time';

export interface PlannedBlock {
  id: string;
  start: string;
  end: string;
  minutes: number;
  kind: 'deep' | 'micro' | 'fixed';
  goldenHour: boolean;
  activity: string;
  modeHint: string;
  overlapWarning?: string;
}

function isGoldenHour(start: string): boolean {
  const m = parseHM(start);
  // Morning peak (06:30–11:30) or afternoon rebound (14:30–17:30)
  return (m >= 390 && m < 690) || (m >= 870 && m < 1050);
}

function findFixedOverlap(start: string, end: string, fixed: { start: string; end: string; label: string }[]): string | undefined {
  const s1 = parseHM(start);
  const e1 = parseHM(end);
  for (const f of fixed) {
    const s2 = parseHM(f.start);
    const e2 = parseHM(f.end);
    if (s1 < e2 && s2 < e1) {
      return `Trùng lịch cố định "${f.label || 'Lịch cố định'}" (${f.start}–${f.end}). Hãy điều chỉnh khung giờ.`;
    }
  }
  return undefined;
}

export function buildTimeBlocks(state: MindState): PlannedBlock[] {
  const env = state.environment_and_bio;
  const domino = state.active_playbook.domino_goal || 'Quân Domino chính';
  const blocks: PlannedBlock[] = [];

  for (const s of env.fixed_schedule) {
    blocks.push({
      id: `f_${s.id}`,
      start: s.start,
      end: s.end,
      minutes: slotMinutes(s),
      kind: 'fixed',
      goldenHour: false,
      activity: s.label || 'Lịch cố định',
      modeHint: 'Cố định',
    });
  }

  for (const s of env.free_long_slots) {
    const mins = slotMinutes(s);
    const golden = isGoldenHour(s.start);
    blocks.push({
      id: `l_${s.id}`,
      start: s.start,
      end: s.end,
      minutes: mins,
      kind: 'deep',
      goldenHour: golden,
      activity: golden ? `Deep Work (Giờ vàng): ${domino}` : `Thực hành 4 bước / Luyện đề: ${domino}`,
      modeHint: mins >= 110 ? 'Block 90/20 (tỷ lệ 80/20)' : 'Block 50/10 hoặc 30/5',
      overlapWarning: findFixedOverlap(s.start, s.end, env.fixed_schedule),
    });
  }

  for (const s of env.free_micro_slots) {
    blocks.push({
      id: `m_${s.id}`,
      start: s.start,
      end: s.end,
      minutes: slotMinutes(s),
      kind: 'micro',
      goldenHour: false,
      activity: s.label ? `Ôn thẻ Ebbinghaus / Nghe (${s.label})` : 'Ôn thẻ Spaced Repetition / Kaizen 6 phút',
      modeHint: 'Khung rảnh vụn (nhẹ)',
      overlapWarning: findFixedOverlap(s.start, s.end, env.fixed_schedule),
    });
  }

  return blocks.sort((a, b) => parseHM(a.start) - parseHM(b.start));
}
