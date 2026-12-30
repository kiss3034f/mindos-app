// Client-side Adaptive Self-Learning & Optimization Memory backed by IndexedDB (mindos_ai_learning_db).
// Honest framing: adapts in-context reminders & local retrieval thresholds on THIS device only.
// Never retrains Google's base model weights and never stores feedback logs in localStorage.
import { uid } from '../engine/time';
import type { ConfidenceLevel } from './confidenceEvaluator';
import { tokenizeVietnamese, truncateToWords } from './sourceRetrieval';

export const AI_LEARNING_DB = 'mindos_ai_learning_db';
export const AI_LEARNING_VERSION = 1;
export const AI_LEARNING_STORE = 'ai_learning_memory';

export const MAX_ADAPTIVE_LESSONS = 2;
export const MAX_ADAPTIVE_WORDS = 80;
export const BASE_MIN_RELEVANCE = 0.45;
export const MAX_MIN_RELEVANCE = 0.65;

export type FeedbackVerdict = 'correct' | 'partial' | 'wrong';
export type FeedbackReasonTag =
  | 'wrong_knowledge'
  | 'hallucinated_source'
  | 'solved_directly'
  | 'too_long'
  | 'off_subject'
  | 'none';

export const FEEDBACK_REASON_LABELS: Record<Exclude<FeedbackReasonTag, 'none'>, string> = {
  wrong_knowledge: 'Sai kiến thức',
  hallucinated_source: 'Tự suy diễn ngoài nguồn',
  solved_directly: 'Giải bài hộ (thiếu gợi ý)',
  too_long: 'Trả lời quá dài / khó hiểu',
  off_subject: 'Lạc môn học',
};

export interface AiFeedbackEntry {
  id: string;
  createdAt: string;
  subject: string;
  queryKeywords: string[];
  querySnippet: string;
  verdict: FeedbackVerdict;
  reasonTag: FeedbackReasonTag;
  userCorrectionRule: string;
  confidenceLevelPredicted: ConfidenceLevel;
  active: boolean;
}

export interface AdaptivePreferences {
  minRelevanceScore: number;
  ultraConcise: boolean;
  tightenedNotice: string | null;
  conciseNotice: string | null;
}

export interface SelfDetectionStats {
  total: number;
  correctCount: number;
  partialCount: number;
  wrongCount: number;
  accuracyPct: number;
  byPredicted: Record<ConfidenceLevel, { total: number; correct: number; wrong: number }>;
}

const memoryFallback = new Map<string, AiFeedbackEntry>();

function hasIndexedDb(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined' && window.indexedDB !== null;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(AI_LEARNING_DB, AI_LEARNING_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AI_LEARNING_STORE)) {
        db.createObjectStore(AI_LEARNING_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB bộ nhớ học tập.'));
  });
}

function runTx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(AI_LEARNING_STORE, mode);
        const store = tx.objectStore(AI_LEARNING_STORE);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Lỗi giao dịch IndexedDB bộ nhớ AI.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      }),
  );
}

export async function listAiFeedback(): Promise<AiFeedbackEntry[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryFallback.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  try {
    const rows = await runTx<AiFeedbackEntry[]>('readonly', (store) => store.getAll());
    return (rows ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return Array.from(memoryFallback.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function recordAiFeedback(input: {
  subject: string;
  query: string;
  verdict: FeedbackVerdict;
  reasonTag?: FeedbackReasonTag;
  userCorrectionRule?: string;
  confidenceLevelPredicted: ConfidenceLevel;
  createdAt?: string;
}): Promise<AiFeedbackEntry> {
  const cleanQuery = input.query.replace(/\s+/g, ' ').trim();
  const tokens = tokenizeVietnamese(cleanQuery).folded;
  const queryKeywords = Array.from(new Set(tokens)).slice(0, 14);
  const entry: AiFeedbackEntry = {
    id: uid('fb'),
    createdAt: input.createdAt || new Date().toISOString(),
    subject: input.subject.trim() || 'Chung',
    queryKeywords,
    querySnippet: cleanQuery.slice(0, 140),
    verdict: input.verdict,
    reasonTag: input.reasonTag ?? 'none',
    userCorrectionRule: (input.userCorrectionRule ?? '').replace(/\s+/g, ' ').trim().slice(0, 180),
    confidenceLevelPredicted: input.confidenceLevelPredicted,
    active: input.verdict !== 'correct',
  };

  if (!hasIndexedDb()) {
    memoryFallback.set(entry.id, entry);
    return entry;
  }
  try {
    await runTx('readwrite', (store) => store.put(entry));
  } catch {
    memoryFallback.set(entry.id, entry);
  }
  return entry;
}

export async function toggleFeedbackRule(id: string, active: boolean): Promise<AiFeedbackEntry | null> {
  const all = await listAiFeedback();
  const found = all.find((e) => e.id === id);
  if (!found) return null;
  const updated: AiFeedbackEntry = { ...found, active };
  if (!hasIndexedDb()) {
    memoryFallback.set(id, updated);
    return updated;
  }
  try {
    await runTx('readwrite', (store) => store.put(updated));
  } catch {
    memoryFallback.set(id, updated);
  }
  return updated;
}

export async function deleteFeedbackRule(id: string): Promise<void> {
  memoryFallback.delete(id);
  if (!hasIndexedDb()) return;
  try {
    await runTx('readwrite', (store) => store.delete(id));
  } catch {
    // ignore
  }
}

export async function resetAiLearningMemory(): Promise<void> {
  memoryFallback.clear();
  if (!hasIndexedDb()) return;
  try {
    await runTx('readwrite', (store) => store.clear());
  } catch {
    // ignore
  }
}

/**
 * Match up to 2 short active correction lessons for the current query & subject.
 * Strictly capped at <= 80 words total to protect user BYOK token quota.
 */
export function matchRelevantLessons(
  query: string,
  subject: string,
  entries: AiFeedbackEntry[],
): {
  matched: AiFeedbackEntry[];
  lessonsBlock: string;
  wordCount: number;
  pastSimilarErrorCount: number;
} {
  const candidates = entries.filter(
    (e) => e.active && (e.verdict === 'wrong' || e.verdict === 'partial'),
  );
  if (candidates.length === 0) {
    return { matched: [], lessonsBlock: '', wordCount: 0, pastSimilarErrorCount: 0 };
  }

  const qFolded = new Set(tokenizeVietnamese(query).folded);
  const subjNorm = subject.trim().toLowerCase();

  const scored = candidates
    .map((e) => {
      const eSubj = e.subject.trim().toLowerCase();
      const sameSubj = subjNorm === 'chung' || !subjNorm || eSubj === subjNorm || eSubj === 'chung';
      let overlap = 0;
      for (const kw of e.queryKeywords) {
        if (qFolded.has(kw)) overlap += 1;
      }
      const ruleTokens = tokenizeVietnamese(e.userCorrectionRule).folded;
      for (const rt of ruleTokens) {
        if (qFolded.has(rt)) overlap += 0.5;
      }
      if (overlap === 0 && !e.userCorrectionRule) return { entry: e, score: 0 };
      const score = overlap * 1.2 + (sameSubj && overlap > 0 ? 0.6 : 0) + (e.userCorrectionRule && sameSubj ? 0.4 : 0);
      return { entry: e, score };
    })
    .filter((item) => item.score >= 0.4)
    .sort((a, b) => b.score - a.score);

  const pastSimilarErrorCount = scored.filter((s) => s.score >= 1.2 && s.entry.verdict === 'wrong').length;
  const matched = scored.slice(0, MAX_ADAPTIVE_LESSONS).map((s) => s.entry);
  if (matched.length === 0) {
    return { matched: [], lessonsBlock: '', wordCount: 0, pastSimilarErrorCount };
  }

  const header = '<USER_CORRECTIONS>';
  const footer = '</USER_CORRECTIONS>';
  // Budget leaving room for XML tags
  const perLessonBudget = Math.max(18, Math.floor((MAX_ADAPTIVE_WORDS - 6) / matched.length));
  const lines = matched.map((m) => {
    const tagLabel = m.reasonTag !== 'none' ? FEEDBACK_REASON_LABELS[m.reasonTag] : 'Lưu ý từ bạn';
    const rawRule = m.userCorrectionRule || `Tránh lặp lỗi "${tagLabel}" ở chủ đề ${m.subject}.`;
    return `- [${tagLabel}] ${truncateToWords(rawRule, perLessonBudget - 3)}`;
  });

  let block = [header, ...lines, footer].join('\n');
  let words = block.trim().split(/\s+/).filter(Boolean);
  if (words.length > MAX_ADAPTIVE_WORDS) {
    const bodyText = truncateToWords(lines.join(' '), MAX_ADAPTIVE_WORDS - 2);
    block = `${header}\n${bodyText}\n${footer}`;
    words = block.trim().split(/\s+/).filter(Boolean);
  }

  return {
    matched,
    lessonsBlock: block,
    wordCount: words.length,
    pastSimilarErrorCount,
  };
}

/**
 * Bounded automatic heuristic self-tuning based on recent user feedback (0 LLM calls).
 */
export function computeAdaptivePreferences(entries: AiFeedbackEntry[]): AdaptivePreferences {
  const recent = entries.filter((e) => e.active || e.verdict !== 'correct').slice(0, 20);
  const hallucinationFlags = recent.filter((e) => e.reasonTag === 'hallucinated_source' && e.active).length;
  const tooLongFlags = recent.filter((e) => e.reasonTag === 'too_long' && e.active).length;

  const tightened = hallucinationFlags >= 2;
  const minRelevanceScore = tightened
    ? Math.min(MAX_MIN_RELEVANCE, Math.round((BASE_MIN_RELEVANCE + 0.05 * Math.min(4, hallucinationFlags)) * 100) / 100)
    : BASE_MIN_RELEVANCE;

  const ultraConcise = tooLongFlags >= 2;

  return {
    minRelevanceScore,
    ultraConcise,
    tightenedNotice: tightened
      ? 'Hệ thống đã tự siết chặt bộ lọc bám tài liệu theo phản hồi của bạn.'
      : null,
    conciseNotice: ultraConcise
      ? 'Hệ thống đã tự rút gọn câu trả lời (≤ 5 dòng) theo phản hồi của bạn.'
      : null,
  };
}

export function computeSelfDetectionStats(entries: AiFeedbackEntry[]): SelfDetectionStats {
  const byPredicted: SelfDetectionStats['byPredicted'] = {
    high: { total: 0, correct: 0, wrong: 0 },
    medium: { total: 0, correct: 0, wrong: 0 },
    low: { total: 0, correct: 0, wrong: 0 },
  };
  let correctCount = 0;
  let partialCount = 0;
  let wrongCount = 0;

  for (const e of entries) {
    const bucket = byPredicted[e.confidenceLevelPredicted];
    if (bucket) bucket.total++;
    if (e.verdict === 'correct') {
      correctCount++;
      if (bucket) bucket.correct++;
    } else if (e.verdict === 'partial') {
      partialCount++;
    } else {
      wrongCount++;
      if (bucket) bucket.wrong++;
    }
  }

  const total = entries.length;
  const accuracyPct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  return {
    total,
    correctCount,
    partialCount,
    wrongCount,
    accuracyPct,
    byPredicted,
  };
}

/**
 * Scrub API keys, emails, phone numbers, and excess personal text before anonymized export.
 */
export function sanitizeForAnonExport(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{8,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+?84|0)\d{8,10}\b/g, '[REDACTED_PHONE]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

/**
 * Export flagged wrong/partial cases into an anonymized JSON schema compatible with
 * mindos-eval/data/golden_dataset_sample20.json (zero API keys, emails, phones, or private raw notes).
 */
export function exportAnonymizedEvalCases(entries: AiFeedbackEntry[]): string {
  const flagged = entries.filter((e) => e.verdict === 'wrong' || e.verdict === 'partial');
  const items = flagged.map((e, idx) => {
    const group =
      e.reasonTag === 'hallucinated_source'
        ? 'source_grounding'
        : e.reasonTag === 'solved_directly'
        ? 'socratic_lock'
        : 'bloom_practice';
    const track = /ielts/i.test(e.subject)
      ? 'IELTS'
      : /lập trình|kỹ năng|skill/i.test(e.subject)
      ? 'SKILL'
      : 'THPT_TLH';
    const reasonText = e.reasonTag !== 'none' ? FEEDBACK_REASON_LABELS[e.reasonTag] : 'Chưa sát ý';
    const scrubbedKeywords = e.queryKeywords.slice(0, 8).join(' ');
    const safePrompt = sanitizeForAnonExport(scrubbedKeywords || e.querySnippet || `Ca lỗi #${idx + 1}`);
    const safeRule = sanitizeForAnonExport(e.userCorrectionRule || `Khắc phục lỗi: ${reasonText}`);

    return {
      id: `USER-FB-${String(idx + 1).padStart(2, '0')}`,
      group,
      split: 'holdout_test',
      track,
      bloom_level: 2,
      prompt: safePrompt,
      expected_sources: [],
      expected: {
        answer_key: safeRule,
        reference_facts: [reasonText, e.subject].filter(Boolean),
      },
      source_reference: 'user_feedback_anonymized',
      annotator_status: 'needs_review',
    };
  });

  return JSON.stringify(
    {
      schema_version: '1.0',
      dataset_name: 'mindos_user_flagged_anon',
      description: 'Bộ ca lỗi AI được người học gắn cờ (đã ẩn danh hoàn toàn, không chứa API Key hay thông tin cá nhân).',
      exported_at: new Date().toISOString(),
      items,
    },
    null,
    2,
  );
}
