// Unified question bank registry with strict 80/20 practice vs holdout_test separation.
import type { BloomLevel, Question, Track } from './types';
import { THPT_QUESTIONS } from './questions-thpt';
import { IELTS_QUESTIONS } from './questions-ielts';
import { SKILL_QUESTIONS } from './questions-skill';
import type { BankStats } from '../components/DataSettingsModal';

export const ALL_QUESTIONS: Question[] = [...THPT_QUESTIONS, ...IELTS_QUESTIONS, ...SKILL_QUESTIONS];

export function getTrackQuestions(track: Track): Question[] {
  if (track === 'IELTS') return IELTS_QUESTIONS;
  if (track === 'SKILL') return SKILL_QUESTIONS;
  return THPT_QUESTIONS;
}

export function getPracticePool(track: Track): Question[] {
  return getTrackQuestions(track).filter((q) => q.dataset_split === 'practice');
}

export function getHoldoutPool(track: Track): Question[] {
  return getTrackQuestions(track).filter((q) => q.dataset_split === 'holdout_test');
}

/** 6-item balanced diagnostic (2 L1, 2 L2, 2 L3) drawn from the practice pool so holdout stays untouched. */
export function getDiagnosticSet(track: Track): Question[] {
  const pool = getPracticePool(track);
  const pick = (lvl: BloomLevel) => pool.filter((q) => q.bloom_level === lvl).slice(0, 2);
  return [...pick(1), ...pick(2), ...pick(3)];
}

/** 6-item balanced Pre-Test 80/20 (2 L1, 2 L2, 2 L3) from practice pool, rotating by roundOffset. */
export function getBalancedPretestSet(track: Track, roundOffset = 0): Question[] {
  const pool = getPracticePool(track);
  const pick = (lvl: BloomLevel) => {
    const items = pool.filter((q) => q.bloom_level === lvl);
    if (items.length === 0) return [];
    const start = (Math.max(0, roundOffset) * 2) % items.length;
    const out: Question[] = [];
    for (let i = 0; i < Math.min(2, items.length); i++) {
      out.push(items[(start + i) % items.length]);
    }
    return out;
  };
  return [...pick(1), ...pick(2), ...pick(3)];
}

export function computeBankStats(): BankStats {
  const tracks: [Track, string, Question[]][] = [
    ['THPT_TLH', 'THPT Toán – Lí – Hóa', THPT_QUESTIONS],
    ['IELTS', 'IELTS', IELTS_QUESTIONS],
    ['SKILL', 'Tự học Kỹ năng / Lập trình', SKILL_QUESTIONS],
  ];
  return {
    total: ALL_QUESTIONS.length,
    byTrack: tracks.map(([track, label, list]) => ({
      track,
      label,
      total: list.length,
      practice: list.filter((q) => q.dataset_split === 'practice').length,
      holdout: list.filter((q) => q.dataset_split === 'holdout_test').length,
      l1: list.filter((q) => q.bloom_level === 1).length,
      l2: list.filter((q) => q.bloom_level === 2).length,
      l3: list.filter((q) => q.bloom_level === 3).length,
    })),
  };
}
