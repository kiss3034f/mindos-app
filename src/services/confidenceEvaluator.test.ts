import { describe, expect, it } from 'vitest';
import {
  detectUnbackedNumericOrFormulaClaims,
  evaluateResponseConfidence,
  validateResponseCitations,
} from './confidenceEvaluator';
import type { SourceCitationPill } from './byokChatService';

const SAMPLE_CITATIONS: SourceCitationPill[] = [
  {
    sourceId: 's1',
    sourceTitle: 'Con lắc đơn',
    chunkIndex: 1,
    label: 'Nguồn: Con lắc đơn • Đoạn #1',
    excerpt: 'Chu kỳ dao động điều hòa T = 2pi căn(l/g).',
  },
  {
    sourceId: 's2',
    sourceTitle: 'Hóa hữu cơ',
    chunkIndex: 2,
    label: 'Nguồn: Hóa hữu cơ • Đoạn #2',
    excerpt: 'Phản ứng xà phòng hóa este tạo muối và ancol.',
  },
];

describe('confidenceEvaluator (zero-token heuristic)', () => {
  it('classifies well-grounded strict responses with valid citations as high confidence', () => {
    const verdict = evaluateResponseConfidence({
      groundingMode: 'strict_user_only',
      reply: 'Chu kỳ con lắc đơn là $T = 2\\pi\\sqrt{l/g}$ [Nguồn: Con lắc đơn • Đoạn #1].',
      topRetrievalScore: 1.65,
      retrievedChunkCount: 2,
      sourceCitations: SAMPLE_CITATIONS,
    });
    expect(verdict.level).toBe('high');
    expect(verdict.badgeLabel).toBe('Tin cậy cao');
    expect(verdict.score).toBeGreaterThanOrEqual(75);
    expect(verdict.citationValidation.validCount).toBe(1);
    expect(verdict.citationValidation.hallucinatedCount).toBe(0);
  });

  it('caps open_verify ("AI ngoài tự do") at medium confidence honestly', () => {
    const verdict = evaluateResponseConfidence({
      groundingMode: 'open_verify',
      reply: 'Theo kiến thức chung, lực hấp dẫn tỉ lệ thuận với tích khối lượng.',
      topRetrievalScore: 0,
      retrievedChunkCount: 0,
    });
    expect(verdict.level).toBe('medium');
    expect(verdict.badgeLabel).toBe('Trung bình — nên xem lại SGK');
    expect(verdict.score).toBeLessThanOrEqual(68);
  });

  it('drops to low confidence when a hallucinated or mismatched citation is detected', () => {
    const check = validateResponseCitations(
      'Xem [Nguồn: Sách Ảo • Đoạn #9] và [S5].',
      SAMPLE_CITATIONS,
      'strict_user_only',
    );
    expect(check.hallucinatedCount).toBe(2);

    const verdict = evaluateResponseConfidence({
      groundingMode: 'strict_user_only',
      reply: 'Theo [Nguồn: Sách Ảo • Đoạn #9], kết quả là 42 m/s.',
      topRetrievalScore: 1.5,
      retrievedChunkCount: 2,
      sourceCitations: SAMPLE_CITATIONS,
    });
    expect(verdict.level).toBe('low');
    expect(verdict.badgeLabel).toBe('Cần kiểm chứng kỹ');
    expect(verdict.reasons[0]).toContain('không khớp nguồn gốc');
  });

  it('flags [Kho MindOS: ...] leaks inside strict_user_only mode as invalid', () => {
    const check = validateResponseCitations(
      'Theo [Kho MindOS: Pareto 20/80], bạn nên ưu tiên 20%.',
      SAMPLE_CITATIONS,
      'strict_user_only',
    );
    expect(check.hallucinatedCount).toBe(1);
    expect(check.validCount).toBe(0);
  });

  it('detects unbacked formulas/numeric claims in grounded modes when zero valid citations exist', () => {
    expect(
      detectUnbackedNumericOrFormulaClaims('Vận tốc chạm đất là $v = 20$ m/s.', 0, 'strict_user_only'),
    ).toBe(true);
    expect(
      detectUnbackedNumericOrFormulaClaims('Vận tốc chạm đất là $v = 20$ m/s.', 1, 'strict_user_only'),
    ).toBe(false);
    expect(
      detectUnbackedNumericOrFormulaClaims('Vận tốc chạm đất là $v = 20$ m/s.', 0, 'open_verify'),
    ).toBe(false);

    const verdict = evaluateResponseConfidence({
      groundingMode: 'combined',
      reply: 'Áp dụng công thức $v = 9.8$ m/s.',
      topRetrievalScore: 0.8,
      retrievedChunkCount: 1,
      sourceCitations: SAMPLE_CITATIONS,
    });
    expect(verdict.hasUnbackedNumericOrFormulaClaims).toBe(true);
    expect(verdict.level).not.toBe('high');
  });

  it('rewards honest abstention in strict_user_only mode as high confidence', () => {
    const verdict = evaluateResponseConfidence({
      groundingMode: 'strict_user_only',
      reply: 'Không tìm thấy thông tin này trong các nguồn bạn đã chọn.',
      topRetrievalScore: 0,
      retrievedChunkCount: 0,
      isStrictNotFound: true,
    });
    expect(verdict.level).toBe('high');
    expect(verdict.score).toBeGreaterThanOrEqual(85);
  });
});
