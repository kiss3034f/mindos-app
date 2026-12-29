// Unified question bank registry with strict 80/20 practice vs holdout_test separation.
import type { BloomLevel, Question, Track } from './types';
import { THPT_QUESTIONS } from './questions-thpt';
import { IELTS_QUESTIONS } from './questions-ielts';
import { SKILL_QUESTIONS } from './questions-skill';
import { questionMatchesSubject } from '../engine/subjects';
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

/**
 * Returns practice questions matching ANY of the user's selected_subjects (across all banks).
 * Falls back to the track's practice pool when no selected subject has prebuilt items.
 */
export function getPracticePoolForSubjects(track: Track, selectedSubjects?: string[]): Question[] {
  if (!selectedSubjects || selectedSubjects.length === 0) return getPracticePool(track);
  const allPractice = ALL_QUESTIONS.filter((q) => q.dataset_split === 'practice');
  const seen = new Set<string>();
  const matched: Question[] = [];
  for (const subj of selectedSubjects) {
    for (const q of allPractice) {
      if (!seen.has(q.id) && questionMatchesSubject(q, subj)) {
        seen.add(q.id);
        matched.push(q);
      }
    }
  }
  return matched.length > 0 ? matched : getPracticePool(track);
}

/** Selected subjects that have prebuilt questions in the bank. */
export function getMatchedBankSubjects(selectedSubjects: string[]): string[] {
  const allPractice = ALL_QUESTIONS.filter((q) => q.dataset_split === 'practice');
  return selectedSubjects.filter((subj) => allPractice.some((q) => questionMatchesSubject(q, subj)));
}

/** Selected custom skills/subjects without prebuilt questions in the bank. */
export function getCustomOnlySubjects(selectedSubjects: string[]): string[] {
  const matched = new Set(getMatchedBankSubjects(selectedSubjects));
  return selectedSubjects.filter((s) => !matched.has(s));
}

/**
 * 6-item balanced diagnostic (2 L1, 2 L2, 2 L3) drawn from practice pool (holdout stays untouched).
 * When selectedSubjects is provided, distributes questions round-robin across ALL matched subjects.
 * Returns [] if the user chose ONLY custom skills with zero prebuilt questions (triggers self-calibration UI).
 */
export function getDiagnosticSet(track: Track, selectedSubjects?: string[]): Question[] {
  if (!selectedSubjects || selectedSubjects.length === 0) {
    const pool = getPracticePool(track);
    const pick = (lvl: BloomLevel) => pool.filter((q) => q.bloom_level === lvl).slice(0, 2);
    return [...pick(1), ...pick(2), ...pick(3)];
  }

  const allPractice = ALL_QUESTIONS.filter((q) => q.dataset_split === 'practice');
  const matchedSubjects = getMatchedBankSubjects(selectedSubjects);
  if (matchedSubjects.length === 0) return [];

  const chosen: Question[] = [];
  const usedIds = new Set<string>();
  const subjectCounts = new Map<string, number>();
  for (const s of matchedSubjects) subjectCounts.set(s, 0);

  const levels: BloomLevel[] = [1, 2, 3];
  for (const lvl of levels) {
    for (let slot = 0; slot < 2; slot++) {
      // Pick from the matched subject with the fewest chosen questions so far
      const orderedSubjects = [...matchedSubjects].sort(
        (a, b) => (subjectCounts.get(a) ?? 0) - (subjectCounts.get(b) ?? 0),
      );
      let picked: Question | null = null;
      let pickedSubj = '';
      for (const s of orderedSubjects) {
        const candidate = allPractice.find(
          (q) => q.bloom_level === lvl && !usedIds.has(q.id) && questionMatchesSubject(q, s),
        );
        if (candidate) {
          picked = candidate;
          pickedSubj = s;
          break;
        }
      }
      if (!picked) {
        picked = allPractice.find(
          (q) => q.bloom_level === lvl && !usedIds.has(q.id) && matchedSubjects.some((s) => questionMatchesSubject(q, s)),
        ) ?? null;
      }
      if (picked) {
        usedIds.add(picked.id);
        chosen.push(picked);
        if (pickedSubj) subjectCounts.set(pickedSubj, (subjectCounts.get(pickedSubj) ?? 0) + 1);
      }
    }
  }

  return chosen;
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
