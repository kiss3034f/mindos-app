import { beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_MIN_RELEVANCE,
  computeAdaptivePreferences,
  computeSelfDetectionStats,
  exportAnonymizedEvalCases,
  matchRelevantLessons,
  MAX_ADAPTIVE_LESSONS,
  MAX_ADAPTIVE_WORDS,
  MAX_MIN_RELEVANCE,
  recordAiFeedback,
  resetAiLearningMemory,
  sanitizeForAnonExport,
} from './adaptiveLearningService';

describe('adaptiveLearningService (IndexedDB memory + bounded self-tuning)', () => {
  beforeEach(async () => {
    await resetAiLearningMemory();
  });

  it('caps matched lessons to <= 2 and total words to <= 80', async () => {
    const longRule = Array.from({ length: 60 }, (_, i) => `chúý${i}`).join(' ');
    const entries = [
      await recordAiFeedback({
        subject: 'Vật lí',
        query: 'chu kỳ con lắc đơn đổi đơn vị cm sang mét',
        verdict: 'wrong',
        reasonTag: 'wrong_knowledge',
        userCorrectionRule: longRule,
        confidenceLevelPredicted: 'high',
      }),
      await recordAiFeedback({
        subject: 'Vật lí',
        query: 'chu kỳ con lắc đơn chiều dài l',
        verdict: 'partial',
        reasonTag: 'too_long',
        userCorrectionRule: longRule,
        confidenceLevelPredicted: 'medium',
      }),
      await recordAiFeedback({
        subject: 'Vật lí',
        query: 'con lắc đơn dao động điều hòa',
        verdict: 'wrong',
        reasonTag: 'hallucinated_source',
        userCorrectionRule: longRule,
        confidenceLevelPredicted: 'low',
      }),
    ];

    const res = matchRelevantLessons('chu kỳ con lắc đơn đổi đơn vị', 'Vật lí', entries);
    expect(res.matched.length).toBeLessThanOrEqual(MAX_ADAPTIVE_LESSONS);
    expect(res.wordCount).toBeLessThanOrEqual(MAX_ADAPTIVE_WORDS);
    expect(res.lessonsBlock).toContain('<USER_CORRECTIONS>');
    expect(res.lessonsBlock).toContain('</USER_CORRECTIONS>');
  });

  it('auto-tunes minRelevanceScore (bounded <= 0.65) and ultraConcise after >= 2 flags', async () => {
    const baseEntries = [
      await recordAiFeedback({
        subject: 'Toán',
        query: 'đạo hàm',
        verdict: 'correct',
        confidenceLevelPredicted: 'high',
      }),
    ];
    const basePrefs = computeAdaptivePreferences(baseEntries);
    expect(basePrefs.minRelevanceScore).toBe(BASE_MIN_RELEVANCE);
    expect(basePrefs.ultraConcise).toBe(false);

    // Add 2 hallucination flags + 2 too_long flags
    const more = [
      await recordAiFeedback({ subject: 'Toán', query: 'q1', verdict: 'wrong', reasonTag: 'hallucinated_source', confidenceLevelPredicted: 'high' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q2', verdict: 'wrong', reasonTag: 'hallucinated_source', confidenceLevelPredicted: 'medium' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q3', verdict: 'wrong', reasonTag: 'hallucinated_source', confidenceLevelPredicted: 'low' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q4', verdict: 'wrong', reasonTag: 'hallucinated_source', confidenceLevelPredicted: 'low' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q5', verdict: 'wrong', reasonTag: 'hallucinated_source', confidenceLevelPredicted: 'low' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q6', verdict: 'partial', reasonTag: 'too_long', confidenceLevelPredicted: 'medium' }),
      await recordAiFeedback({ subject: 'Toán', query: 'q7', verdict: 'partial', reasonTag: 'too_long', confidenceLevelPredicted: 'medium' }),
    ];

    const tuned = computeAdaptivePreferences([...more, ...baseEntries]);
    expect(tuned.minRelevanceScore).toBeGreaterThan(BASE_MIN_RELEVANCE);
    expect(tuned.minRelevanceScore).toBeLessThanOrEqual(MAX_MIN_RELEVANCE);
    expect(tuned.tightenedNotice).toContain('tự siết chặt bộ lọc bám tài liệu');
    expect(tuned.ultraConcise).toBe(true);
    expect(tuned.conciseNotice).toContain('≤ 5 dòng');
  });

  it('computes accurate self-detection calibration stats', async () => {
    const entries = [
      await recordAiFeedback({ subject: 'Toán', query: 'a', verdict: 'correct', confidenceLevelPredicted: 'high' }),
      await recordAiFeedback({ subject: 'Toán', query: 'b', verdict: 'correct', confidenceLevelPredicted: 'high' }),
      await recordAiFeedback({ subject: 'Toán', query: 'c', verdict: 'wrong', reasonTag: 'wrong_knowledge', confidenceLevelPredicted: 'low' }),
      await recordAiFeedback({ subject: 'Toán', query: 'd', verdict: 'partial', reasonTag: 'too_long', confidenceLevelPredicted: 'medium' }),
    ];
    const stats = computeSelfDetectionStats(entries);
    expect(stats.total).toBe(4);
    expect(stats.correctCount).toBe(2);
    expect(stats.partialCount).toBe(1);
    expect(stats.wrongCount).toBe(1);
    expect(stats.accuracyPct).toBe(50);
    expect(stats.byPredicted.high.correct).toBe(2);
    expect(stats.byPredicted.low.wrong).toBe(1);
  });

  it('strictly anonymizes API keys, emails, and phones on eval JSON export', async () => {
    const dirtyRule = 'Lỗi key AIzaSySecret123456789 và AQ.Ab8SecretKey999 email hoc.sinh@gmail.com sđt 0912345678';
    expect(sanitizeForAnonExport(dirtyRule)).not.toContain('AIzaSySecret123456789');
    expect(sanitizeForAnonExport(dirtyRule)).not.toContain('AQ.Ab8SecretKey999');
    expect(sanitizeForAnonExport(dirtyRule)).not.toContain('hoc.sinh@gmail.com');
    expect(sanitizeForAnonExport(dirtyRule)).not.toContain('0912345678');

    const entry = await recordAiFeedback({
      subject: 'Hóa học',
      query: 'phản ứng este liên hệ hoc.sinh@gmail.com AIzaSySecret123456789',
      verdict: 'wrong',
      reasonTag: 'hallucinated_source',
      userCorrectionRule: dirtyRule,
      confidenceLevelPredicted: 'medium',
    });

    const exportedRaw = exportAnonymizedEvalCases([entry]);
    expect(exportedRaw).not.toContain('AIzaSySecret123456789');
    expect(exportedRaw).not.toContain('AQ.Ab8SecretKey999');
    expect(exportedRaw).not.toContain('hoc.sinh@gmail.com');
    expect(exportedRaw).not.toContain('0912345678');

    const parsed = JSON.parse(exportedRaw) as {
      schema_version: string;
      items: { id: string; group: string; split: string; expected: { answer_key: string } }[];
    };
    expect(parsed.schema_version).toBe('1.0');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].group).toBe('source_grounding');
    expect(parsed.items[0].split).toBe('holdout_test');
    expect(parsed.items[0].expected.answer_key).toContain('[REDACTED_KEY]');
  });
});
