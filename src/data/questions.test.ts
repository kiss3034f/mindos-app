import { describe, it, expect } from 'vitest';
import { ALL_QUESTIONS, computeBankStats, getBalancedPretestSet, getDiagnosticSet, getHoldoutPool, getPracticePool } from './questions';
import type { Track } from './types';

describe('Question Bank Integrity (Steps 1–4 of 5-Step Data Pipeline)', () => {
  it('contains 90 unique questions (30 per track) with exact 80/20 practice/holdout split', () => {
    expect(ALL_QUESTIONS).toHaveLength(90);
    const ids = new Set(ALL_QUESTIONS.map((q) => q.id));
    expect(ids.size).toBe(90);

    const stats = computeBankStats();
    for (const row of stats.byTrack) {
      expect(row.total).toBe(30);
      expect(row.practice).toBe(24);
      expect(row.holdout).toBe(6);
      expect(row.l1).toBe(10);
      expect(row.l2).toBe(10);
      expect(row.l3).toBe(10);
    }
  });

  it('keeps diagnostic set disjoint from holdout_test and balanced 2/2/2 across Bloom levels', () => {
    for (const track of ['THPT_TLH', 'IELTS', 'SKILL'] as Track[]) {
      const diag = getDiagnosticSet(track);
      const holdoutIds = new Set(getHoldoutPool(track).map((q) => q.id));
      expect(diag).toHaveLength(6);
      expect(diag.filter((q) => q.bloom_level === 1)).toHaveLength(2);
      expect(diag.filter((q) => q.bloom_level === 2)).toHaveLength(2);
      expect(diag.filter((q) => q.bloom_level === 3)).toHaveLength(2);
      for (const q of diag) {
        expect(q.dataset_split).toBe('practice');
        expect(holdoutIds.has(q.id)).toBe(false);
      }
      expect(getPracticePool(track)).toHaveLength(24);
      expect(getHoldoutPool(track)).toHaveLength(6);
    }
  });

  it('builds balanced rotating Pre-Test 80/20 sets strictly from practice pool', () => {
    for (const track of ['THPT_TLH', 'IELTS', 'SKILL'] as Track[]) {
      const holdoutIds = new Set(getHoldoutPool(track).map((q) => q.id));
      const r0 = getBalancedPretestSet(track, 0);
      const r1 = getBalancedPretestSet(track, 1);
      expect(r0).toHaveLength(6);
      expect(r1).toHaveLength(6);
      expect(r0.filter((q) => q.bloom_level === 1)).toHaveLength(2);
      expect(r0.filter((q) => q.bloom_level === 2)).toHaveLength(2);
      expect(r0.filter((q) => q.bloom_level === 3)).toHaveLength(2);
      expect(r1.filter((q) => q.bloom_level === 1)).toHaveLength(2);
      expect(r1.filter((q) => q.bloom_level === 2)).toHaveLength(2);
      expect(r1.filter((q) => q.bloom_level === 3)).toHaveLength(2);
      expect(r0.some((q) => holdoutIds.has(q.id))).toBe(false);
      expect(r1.some((q) => holdoutIds.has(q.id))).toBe(false);
      expect(r0.map((q) => q.id)).not.toEqual(r1.map((q) => q.id));
    }
  });

  it('every question has verifiable source_reference, 4 options, trap_hint, 2–3 socratic questions, and explanation', () => {
    for (const q of ALL_QUESTIONS) {
      expect(q.source_reference.trim().length).toBeGreaterThan(5);
      expect(q.options).toHaveLength(4);
      expect(q.answer_index).toBeGreaterThanOrEqual(0);
      expect(q.answer_index).toBeLessThanOrEqual(3);
      expect(q.trap_hint.trim().length).toBeGreaterThan(5);
      expect(q.socratic_questions.length).toBeGreaterThanOrEqual(2);
      expect(q.explanation.trim().length).toBeGreaterThan(10);
      expect(q.reverse_question.trim().length).toBeGreaterThan(5);
    }
  });
});
