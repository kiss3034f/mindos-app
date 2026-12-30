// Zero-token deterministic correctness & confidence detector for MindOS AI responses.
// Runs 100% client-side (0 extra LLM API calls).
import type { GroundingMode } from '../state/schema';
import type { SourceCitationPill } from './byokChatService';
import { stripVietnameseAccents } from './sourceRetrieval';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface CitationValidationResult {
  totalCitationsFound: number;
  validCount: number;
  hallucinatedCount: number;
  validLabels: string[];
  hallucinatedLabels: string[];
}

export interface ConfidenceVerdict {
  level: ConfidenceLevel;
  score: number; // 0..100
  badgeLabel: string;
  reasons: string[];
  citationValidation: CitationValidationResult;
  hasUnbackedNumericOrFormulaClaims: boolean;
}

export interface ConfidenceEvalInput {
  groundingMode: GroundingMode | 'open_ai';
  reply: string;
  topRetrievalScore: number;
  retrievedChunkCount: number;
  sourceCitations?: SourceCitationPill[];
  pastSimilarErrorCount?: number;
  isStrictNotFound?: boolean;
}

function normTitle(s: string): string {
  return stripVietnameseAccents(s).replace(/\s+/g, ' ').trim();
}

/**
 * Validate citation tags inside an AI reply against the actual retrieved user source chunks.
 * Supports: [Nguồn: Title • Đoạn #n], [Nguồn của bạn: Title • Đoạn #n], [Kho MindOS: ...], and [S#].
 */
export function validateResponseCitations(
  reply: string,
  sourceCitations: SourceCitationPill[] = [],
  groundingMode: GroundingMode | 'open_ai' = 'combined',
): CitationValidationResult {
  const validLabels: string[] = [];
  const hallucinatedLabels: string[] = [];
  const seen = new Set<string>();
  const mode: GroundingMode = groundingMode === 'open_ai' ? 'open_verify' : groundingMode;

  const lookupByTitleChunk = new Set(
    sourceCitations.map((c) => `${normTitle(c.sourceTitle)}::${c.chunkIndex}`),
  );
  const lookupByChunkIndex = new Set(sourceCitations.map((c) => c.chunkIndex));

  // 1. [Nguồn: Title • Đoạn #n] or [Nguồn của bạn: Title • Đoạn #n]
  const srcRe = /\[Nguồn(?:\s+của\s+bạn)?:\s*([^\]•]+?)\s*[•·-]\s*Đoạn\s*#?(\d+)\s*\]/gi;
  let m: RegExpExecArray | null;
  while ((m = srcRe.exec(reply)) !== null) {
    const raw = m[0].trim();
    if (seen.has(raw)) continue;
    seen.add(raw);
    const title = normTitle(m[1]);
    const chunkNum = Number(m[2]);
    const exactMatch = lookupByTitleChunk.has(`${title}::${chunkNum}`);
    const fuzzyMatch =
      exactMatch ||
      sourceCitations.some(
        (c) =>
          c.chunkIndex === chunkNum &&
          (normTitle(c.sourceTitle).includes(title) || title.includes(normTitle(c.sourceTitle))),
      );
    if (fuzzyMatch) {
      validLabels.push(raw);
    } else if (sourceCitations.length === 0 || !lookupByChunkIndex.has(chunkNum) || !fuzzyMatch) {
      hallucinatedLabels.push(raw);
    }
  }

  // 2. [S#] shorthand citations
  const sRe = /\[S(\d+)\]/g;
  while ((m = sRe.exec(reply)) !== null) {
    const raw = m[0];
    if (seen.has(raw)) continue;
    seen.add(raw);
    const idx = Number(m[1]);
    if (idx >= 1 && idx <= sourceCitations.length) {
      validLabels.push(raw);
    } else {
      hallucinatedLabels.push(raw);
    }
  }

  // 3. [Kho MindOS: ...] — valid in combined mode, invalid leak in strict_user_only mode
  const kbRe = /\[Kho MindOS:\s*[^\]]+\]/gi;
  while ((m = kbRe.exec(reply)) !== null) {
    const raw = m[0].trim();
    if (seen.has(raw)) continue;
    seen.add(raw);
    if (mode === 'strict_user_only') {
      hallucinatedLabels.push(raw);
    } else {
      validLabels.push(raw);
    }
  }

  return {
    totalCitationsFound: validLabels.length + hallucinatedLabels.length,
    validCount: validLabels.length,
    hallucinatedCount: hallucinatedLabels.length,
    validLabels,
    hallucinatedLabels,
  };
}

/**
 * Lightweight heuristic: flags formulas or concrete numeric/unit claims when a grounded
 * response (`strict_user_only` or `combined`) carries ZERO valid citations.
 */
export function detectUnbackedNumericOrFormulaClaims(
  reply: string,
  validCitationCount: number,
  groundingMode: GroundingMode | 'open_ai',
): boolean {
  const mode: GroundingMode = groundingMode === 'open_ai' ? 'open_verify' : groundingMode;
  if (mode === 'open_verify' || validCitationCount > 0) return false;
  if (!reply || !reply.trim()) return false;

  const hasLatex = /\$\$[\s\S]+?\$\$|\$[^$\n]+\$/.test(reply);
  const hasEquation = /[a-zA-Z0-9)]\s*=\s*[-+]?\d+(?:[.,]\d+)?/.test(reply);
  const hasUnitValue = /\b\d+(?:[.,]\d+)?\s*(?:m\/s|km\/h|mol|lít|kg|cm|mm|Hz|Ohm|Ω|°C|%|J|N|V|A|W)\b/i.test(reply);
  return hasLatex || hasEquation || hasUnitValue;
}

export function evaluateResponseConfidence(input: ConfidenceEvalInput): ConfidenceVerdict {
  const mode: GroundingMode = input.groundingMode === 'open_ai' ? 'open_verify' : input.groundingMode;
  const sourceCitations = input.sourceCitations ?? [];
  const pastErr = Math.max(0, input.pastSimilarErrorCount ?? 0);

  const citationValidation = validateResponseCitations(input.reply, sourceCitations, mode);
  const hasUnbackedNumericOrFormulaClaims = detectUnbackedNumericOrFormulaClaims(
    input.reply,
    citationValidation.validCount,
    mode,
  );

  // Honest abstention in strict mode when source has no answer
  if (input.isStrictNotFound) {
    return {
      level: 'high',
      score: 90,
      badgeLabel: 'Tin cậy cao',
      reasons: ['AI đã trung thực báo không tìm thấy thay vì tự suy diễn ngoài tài liệu.'],
      citationValidation,
      hasUnbackedNumericOrFormulaClaims: false,
    };
  }

  let score = mode === 'strict_user_only' ? 62 : mode === 'combined' ? 56 : 52;
  const reasons: string[] = [];

  if (mode === 'open_verify') {
    reasons.push('Chế độ AI tự do chưa có tài liệu cá nhân đối chiếu.');
  } else if (input.retrievedChunkCount >= 2 && input.topRetrievalScore >= 1.2) {
    score += 22;
    reasons.push(`Khớp rõ ${input.retrievedChunkCount} đoạn từ tài liệu bạn chọn.`);
  } else if (input.retrievedChunkCount >= 1 && input.topRetrievalScore >= 0.7) {
    score += 14;
    reasons.push(`Có ${input.retrievedChunkCount} đoạn tài liệu liên quan để đối chiếu.`);
  } else if (input.retrievedChunkCount === 0) {
    score -= 24;
    reasons.push('Chưa tìm thấy đoạn tài liệu khớp rõ trong nguồn đang bật.');
  } else {
    score += 6;
    reasons.push('Độ khớp nguồn ở mức vừa phải — nên đọc kèm bản gốc.');
  }

  if (citationValidation.validCount > 0) {
    score += 12;
    reasons.push(`Đã kiểm chứng ${citationValidation.validCount} trích dẫn khớp nguồn.`);
  }
  if (citationValidation.hallucinatedCount > 0) {
    score -= 32 * Math.min(2, citationValidation.hallucinatedCount);
    reasons.unshift(
      `Phát hiện ${citationValidation.hallucinatedCount} trích dẫn không khớp nguồn gốc.`,
    );
  }

  if (hasUnbackedNumericOrFormulaClaims) {
    score -= 22;
    reasons.push('Có công thức hoặc số liệu nhưng chưa gắn trích dẫn nguồn.');
  }

  if (pastErr >= 1) {
    score -= 10 * Math.min(2, pastErr);
    reasons.push(`Bạn từng báo lỗi ở ${pastErr} câu hỏi tương tự trước đây.`);
  }

  // Honest ceiling for free-AI mode without user sources
  if (mode === 'open_verify') {
    score = Math.min(score, 68);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let level: ConfidenceLevel;
  let badgeLabel: string;
  if (score >= 75 && citationValidation.hallucinatedCount === 0 && mode !== 'open_verify') {
    level = 'high';
    badgeLabel = 'Tin cậy cao';
  } else if (score >= 45 && citationValidation.hallucinatedCount === 0) {
    level = 'medium';
    badgeLabel = 'Trung bình — nên xem lại SGK';
  } else {
    level = 'low';
    badgeLabel = 'Cần kiểm chứng kỹ';
  }

  return {
    level,
    score,
    badgeLabel,
    reasons: reasons.slice(0, 3),
    citationValidation,
    hasUnbackedNumericOrFormulaClaims,
  };
}
