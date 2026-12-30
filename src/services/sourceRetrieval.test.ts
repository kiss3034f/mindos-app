import { describe, expect, it } from 'vitest';
import {
  buildGroundedContext,
  chunkDocument,
  MAX_RAG_CHUNK_WORDS,
  MAX_RAG_USER_CHUNKS,
  retrieveTopChunks,
  runOfflineSourceStudyAction,
  STRICT_NOT_FOUND_MESSAGE,
  type StoredCustomSource,
} from './sourceRetrieval';
import { answerOfflineSocratic } from './byokChatService';
import { defaultState } from '../state/schema';

function makeSource(overrides: Partial<StoredCustomSource> & { id: string; title: string; rawText: string }): StoredCustomSource {
  const chunks = chunkDocument({
    sourceId: overrides.id,
    sourceTitle: overrides.title,
    subjectTag: overrides.subjectTag ?? 'Vật lí',
    rawText: overrides.rawText,
  });
  return {
    id: overrides.id,
    title: overrides.title,
    subjectTag: overrides.subjectTag ?? 'Vật lí',
    kind: overrides.kind ?? 'note',
    rawText: overrides.rawText,
    wordCount: overrides.rawText.trim().split(/\s+/).length,
    chunks,
    enabled: overrides.enabled ?? true,
    createdAt: new Date().toISOString(),
  };
}

describe('sourceRetrieval chunking & BM25', () => {
  it('chunks long documents (~1000 words) into overlapping ~350-500 word chunks with 1-based indices', () => {
    const para = Array.from({ length: 120 }, (_, i) => `tuvung${i}`).join(' ');
    const longText = Array.from({ length: 9 }, () => para).join('\n\n'); // 1080 words
    const chunks = chunkDocument({ sourceId: 's1', sourceTitle: 'Sách dài', subjectTag: 'Toán', rawText: longText });
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0].chunkIndex).toBe(1);
    expect(chunks[1].chunkIndex).toBe(2);
    for (const c of chunks) {
      expect(c.wordCount).toBeLessThanOrEqual(520);
    }
  });

  it('retrieves matching Vietnamese chunks for both accented and unaccented queries', () => {
    const src1 = makeSource({
      id: 's1',
      title: 'Con lắc đơn',
      rawText: 'Chu kỳ dao động điều hòa của con lắc đơn là T = 2pi căn(l/g). Cần đổi chiều dài từ cm sang mét.',
    });
    const src2 = makeSource({
      id: 's2',
      title: 'Hóa hữu cơ',
      rawText: 'Este phản ứng thủy phân trong môi trường kiềm gọi là phản ứng xà phòng hóa.',
      subjectTag: 'Hóa học',
    });

    const hitAccented = retrieveTopChunks('chu kỳ con lắc đơn', [src1, src2], 4);
    expect(hitAccented.length).toBeGreaterThan(0);
    expect(hitAccented[0].sourceId).toBe('s1');
    expect(hitAccented[0].citation).toContain('Con lắc đơn');

    const hitUnaccented = retrieveTopChunks('xa phong hoa este', [src1, src2], 4);
    expect(hitUnaccented.length).toBeGreaterThan(0);
    expect(hitUnaccented[0].sourceId).toBe('s2');
  });

  it('strictly isolates user sources when mode === "strict_user_only"', () => {
    const enabledSrc = makeSource({
      id: 's1',
      title: 'Ghi chú Quantum Alpha',
      rawText: 'Dự án Alpha99 sử dụng mã định danh bí mật ZEBRA-742 cho bài tập thực hành.',
      enabled: true,
    });
    const disabledSrc = makeSource({
      id: 's2',
      title: 'Nguồn đang tắt',
      rawText: 'Thuật toán Beta88 có hằng số OMEGA-999.',
      enabled: false,
    });

    // Built-in MindOS topic ("Dunning-Kruger" / "Ebbinghaus") MUST NOT leak in strict_user_only mode
    const ctxOutOfSource = buildGroundedContext({
      query: 'Hiệu ứng Dunning-Kruger và đường cong Ebbinghaus là gì?',
      mode: 'strict_user_only',
      sources: [enabledSrc, disabledSrc],
      includeMindosKb: true,
    });
    expect(ctxOutOfSource.mindosChunks).toEqual([]);
    expect(ctxOutOfSource.userChunks).toEqual([]);

    // Unchecked source MUST be excluded
    const ctxDisabled = buildGroundedContext({
      query: 'OMEGA-999 là gì?',
      mode: 'strict_user_only',
      sources: [enabledSrc, disabledSrc],
      includeMindosKb: true,
    });
    expect(ctxDisabled.userChunks).toEqual([]);

    // In-source fact MUST return citation
    const ctxInSource = buildGroundedContext({
      query: 'mã định danh ZEBRA-742 của dự án Alpha99',
      mode: 'strict_user_only',
      sources: [enabledSrc, disabledSrc],
      includeMindosKb: true,
    });
    expect(ctxInSource.userChunks).toHaveLength(1);
    expect(ctxInSource.userChunks[0].citation).toBe('[Nguồn: Ghi chú Quantum Alpha • Đoạn #1]');
    expect(ctxInSource.mindosChunks).toEqual([]);
  });

  it('offline Socratic fallback respects strict_user_only citations and not-found notice', () => {
    const src = makeSource({
      id: 's1',
      title: 'Đề cương Quang học',
      rawText: 'Tán sắc ánh sáng trắng qua lăng kính tách thành dải màu từ đỏ đến tím vì chiết suất phụ thuộc bước sóng.',
    });
    const st = defaultState();

    const inSourceReply = answerOfflineSocratic('Tán sắc ánh sáng trắng qua lăng kính thế nào?', st, 'study', null, {
      groundingMode: 'strict_user_only',
      sources: [src],
      includeMindosKb: true,
    });
    expect(inSourceReply).toContain('[Nguồn: Đề cương Quang học • Đoạn #1]');

    const outOfSourceReply = answerOfflineSocratic('Thủ đô nước Pháp là thành phố nào?', st, 'study', null, {
      groundingMode: 'strict_user_only',
      sources: [src],
      includeMindosKb: true,
    });
    expect(outOfSourceReply).toBe(STRICT_NOT_FOUND_MESSAGE);
  });

  it('generates 3 Active Recall cards from checked sources', () => {
    const src = makeSource({
      id: 's1',
      title: 'Định luật Ohm',
      rawText: 'Cường độ dòng điện chạy qua dây dẫn tỉ lệ thuận với hiệu điện thế. Điện trở đặc trưng cho sự cản trở dòng điện. Đơn vị điện trở là Ohm ký hiệu chữ Omega.',
    });
    const res = runOfflineSourceStudyAction('active_recall_3', [src]);
    expect(res.recallCards?.length).toBeGreaterThanOrEqual(1);
    expect(res.recallCards?.[0].citation).toContain('[Nguồn: Định luật Ohm • Đoạn #1]');
  });

  it('caps injected user chunks to max 3 and truncates oversized chunks to ~280 words', () => {
    const oversizedText = Array.from({ length: 420 }, (_, i) => `daodong${i % 5 === 0 ? 'dieuhoa' : i}`).join(' ');
    const matchingSources: StoredCustomSource[] = [1, 2, 3, 4, 5].map((n) => ({
      id: `s${n}`,
      title: `Con lắc tài liệu ${n}`,
      subjectTag: 'Vật lí',
      kind: 'note',
      rawText: `con lắc đơn ${oversizedText}`,
      wordCount: 423,
      chunks: [
        {
          id: `s${n}_c1`,
          sourceId: `s${n}`,
          sourceTitle: `Con lắc tài liệu ${n}`,
          subjectTag: 'Vật lí',
          chunkIndex: 1,
          text: `con lắc đơn ${oversizedText}`,
          wordCount: 423,
        },
      ],
      enabled: true,
      createdAt: new Date().toISOString(),
    }));
    const distractors: StoredCustomSource[] = [6, 7, 8, 9, 10].map((n) =>
      makeSource({
        id: `d${n}`,
        title: `Hóa hữu cơ ${n}`,
        subjectTag: 'Hóa học',
        rawText: 'Este phản ứng thủy phân trong môi trường kiềm gọi là phản ứng xà phòng hóa.',
      }),
    );

    const ctx = buildGroundedContext({
      query: 'con lắc đơn daodongdieuhoa',
      mode: 'strict_user_only',
      sources: [...matchingSources, ...distractors],
      includeMindosKb: false,
      topK: 10,
    });
    expect(ctx.userChunks).toHaveLength(MAX_RAG_USER_CHUNKS);
    const bodyWithoutTags = ctx.formattedPromptBlock
      .replace(/<\/?USER_SOURCES>/g, '')
      .split(/\[Nguồn:[^\]]+\]\n/)
      .filter((part) => part.trim().length > 0);
    expect(bodyWithoutTags).toHaveLength(MAX_RAG_USER_CHUNKS);
    for (const part of bodyWithoutTags) {
      expect(part.trim().split(/\s+/).length).toBeLessThanOrEqual(MAX_RAG_CHUNK_WORDS);
    }
  });

  it('never injects user or MindOS chunks in open_verify mode ("AI ngoài tự do")', () => {
    const src = makeSource({
      id: 's1',
      title: 'Con lắc đơn',
      rawText: 'Chu kỳ dao động điều hòa con lắc đơn T = 2pi căn(l/g).',
    });
    const ctx = buildGroundedContext({
      query: 'chu kỳ con lắc đơn Ebbinghaus',
      mode: 'open_verify',
      sources: [src],
      includeMindosKb: true,
      fallbackToLeadChunks: true,
    });
    expect(ctx.userChunks).toEqual([]);
    expect(ctx.mindosChunks).toEqual([]);
    expect(ctx.formattedPromptBlock).toBe('');
  });
});
