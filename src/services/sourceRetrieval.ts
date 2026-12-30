// Zero-dependency Vietnamese-friendly chunking & BM25 lexical retrieval engine for MindOS Custom Source Studio.
// Strict grounding invariant: mode === 'strict_user_only' NEVER retrieves or injects built-in MindOS knowledge.
import type { GroundingMode } from '../state/schema';
import { METHODS } from '../data/methods';
import { BIASES } from '../data/biases';
import { DIGITAL_MINIMALISM_4, GLUCOSE_6_TIPS, PARETO_10_PRINCIPLES, SLEEP_DO_6 } from '../data/knowledge';

export const STRICT_NOT_FOUND_MESSAGE =
  'Không tìm thấy thông tin này trong các nguồn bạn đã chọn. Hãy bật thêm nguồn liên quan hoặc bổ sung tài liệu.';

export const MAX_RAG_USER_CHUNKS = 3;
export const MAX_RAG_CHUNK_WORDS = 280;
export const MAX_MINDOS_KB_CHUNKS = 2;
export const MAX_MINDOS_KB_WORDS = 150;

export function truncateToWords(text: string, maxWords: number): string {
  const trimmed = text.trim();
  if (!trimmed || maxWords <= 0) return '';
  const words = trimmed.split(/\s+/);
  if (words.length <= maxWords) return trimmed;
  return `${words.slice(0, maxWords).join(' ')}…`;
}

export type SourceStudyAction =
  | 'summary_20_80'
  | 'active_recall_3'
  | 'compare_table'
  | 'chavruta_debate';

export interface SourceChunk {
  id: string;
  sourceId: string;
  sourceTitle: string;
  subjectTag: string;
  chunkIndex: number; // 1-based ("Đoạn #1")
  text: string;
  wordCount: number;
}

export interface StoredCustomSource {
  id: string;
  title: string;
  subjectTag: string;
  kind: 'note' | 'problem' | 'summary' | 'file';
  sourceFormat?: 'pdf' | 'docx' | 'image' | 'text';
  fileName?: string;
  rawText: string;
  wordCount: number;
  chunks: SourceChunk[];
  enabled: boolean;
  createdAt: string;
}

export function inferSourceFormat(
  src: Pick<StoredCustomSource, 'sourceFormat' | 'fileName' | 'kind'>,
): 'pdf' | 'docx' | 'image' | 'text' {
  if (src.sourceFormat) return src.sourceFormat;
  const ext = (src.fileName ?? '').split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'image';
  return 'text';
}

export interface RetrievedChunk extends SourceChunk {
  score: number;
  citation: string;
}

export interface RetrievedMindosChunk {
  id: string;
  title: string;
  text: string;
  score: number;
  citation: string;
}

export interface GroundedContext {
  mode: GroundingMode;
  userChunks: RetrievedChunk[];
  mindosChunks: RetrievedMindosChunk[];
  enabledSourceCount: number;
  topRetrievalScore: number;
  formattedPromptBlock: string;
}

export interface GeneratedRecallCard {
  front: string;
  back: string;
  citation: string;
}

const VI_STOPWORDS = new Set([
  'va', 'la', 'cua', 'cho', 'trong', 'voi', 'cac', 'nhung', 'mot', 'nay', 'kia', 'do', 'thi', 'ma',
  'khi', 'de', 'duoc', 'bi', 'co', 'khong', 'nhu', 'tu', 'den', 'tai', 'o', 've', 'theo', 'bang',
  'hay', 'hoac', 'se', 'da', 'dang', 'rat', 'nhieu', 'it', 'hon', 'nhat', 'moi', 'moi', 'sau', 'truoc',
  'toi', 'ban', 'minh', 'em', 'anh', 'chi', 'chung', 'nguoi', 'the', 'nao', 'gi', 'sao', 'vi', 'boi',
  'ra', 'vao', 'len', 'xuong', 'lam', 'noi', 'biet', 'hieu', 'cau', 'hoi', 'tra', 'loi', 'tom', 'tat',
  'the', 'is', 'are', 'of', 'to', 'in', 'and', 'or', 'for', 'a', 'an', 'on', 'with', 'that', 'this',
]);

export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function tokenizeVietnamese(text: string): { exact: string[]; folded: string[] } {
  const norm = text.normalize('NFC').toLowerCase();
  const rawTokens = norm.match(/[\p{L}\p{N}]+/gu) ?? [];
  const exact: string[] = [];
  const folded: string[] = [];
  for (const tok of rawTokens) {
    const f = stripVietnameseAccents(tok);
    if (f.length < 2 && !/\d/.test(f)) continue;
    if (VI_STOPWORDS.has(f)) continue;
    exact.push(tok);
    folded.push(f);
  }
  return { exact, folded };
}

function buildBigrams(tokens: string[]): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    set.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return set;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Split raw text into overlapping chunks (~250–300 words, ~40-word overlap) respecting paragraph boundaries.
 */
export function chunkDocument(params: {
  sourceId: string;
  sourceTitle: string;
  subjectTag: string;
  rawText: string;
  targetWords?: number;
  maxWords?: number;
  overlapWords?: number;
}): SourceChunk[] {
  const {
    sourceId,
    sourceTitle,
    subjectTag,
    rawText,
    targetWords = 260,
    maxWords = 300,
    overlapWords = 40,
  } = params;

  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const rawParagraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Split any oversized paragraph exceeding maxWords into word slices
  const units: string[] = [];
  for (const para of rawParagraphs) {
    const words = para.split(/\s+/);
    if (words.length <= maxWords) {
      units.push(para);
    } else {
      let start = 0;
      while (start < words.length) {
        const end = Math.min(words.length, start + targetWords);
        units.push(words.slice(start, end).join(' '));
        if (end >= words.length) break;
        start = Math.max(start + 1, end - overlapWords);
      }
    }
  }

  const chunks: SourceChunk[] = [];
  let buf: string[] = [];
  let bufWords = 0;

  const flushChunk = () => {
    if (buf.length === 0) return;
    const text = buf.join('\n\n').trim();
    if (!text) return;
    const chunkIndex = chunks.length + 1;
    chunks.push({
      id: `${sourceId}_c${chunkIndex}`,
      sourceId,
      sourceTitle,
      subjectTag,
      chunkIndex,
      text,
      wordCount: countWords(text),
    });
  };

  for (const unit of units) {
    const wCount = countWords(unit);
    if (bufWords > 0 && bufWords + wCount > targetWords && bufWords + wCount > Math.min(maxWords, targetWords + 40)) {
      const prevJoined = buf.join('\n\n');
      flushChunk();
      // Keep ~overlapWords tail from the previous chunk for context continuity
      const prevWords = prevJoined.split(/\s+/);
      const tail = prevWords.length > overlapWords ? prevWords.slice(-overlapWords).join(' ') : '';
      buf = tail ? [tail, unit] : [unit];
      bufWords = (tail ? countWords(tail) : 0) + wCount;
    } else if (bufWords > 0 && bufWords + wCount > maxWords) {
      const prevJoined = buf.join('\n\n');
      flushChunk();
      const prevWords = prevJoined.split(/\s+/);
      const tail = prevWords.length > overlapWords ? prevWords.slice(-overlapWords).join(' ') : '';
      buf = tail ? [tail, unit] : [unit];
      bufWords = (tail ? countWords(tail) : 0) + wCount;
    } else {
      buf.push(unit);
      bufWords += wCount;
    }
  }
  flushChunk();

  return chunks;
}

interface IndexedDoc<T> {
  item: T;
  folded: string[];
  tf: Map<string, number>;
  exactSet: Set<string>;
  bigrams: Set<string>;
  titleFoldedSet: Set<string>;
  len: number;
}

function scoreBm25<T>(
  query: string,
  docs: { item: T; text: string; title?: string }[],
  topK: number,
  minScore = 0.45,
): { item: T; score: number }[] {
  if (docs.length === 0) return [];
  const qTok = tokenizeVietnamese(query);
  if (qTok.folded.length === 0) return [];

  const qUniqueFolded = Array.from(new Set(qTok.folded));
  const qExactSet = new Set(qTok.exact);
  const qBigrams = buildBigrams(qTok.folded);

  const indexed: IndexedDoc<T>[] = docs.map((d) => {
    const t = tokenizeVietnamese(d.text);
    const titleTok = d.title ? tokenizeVietnamese(d.title).folded : [];
    const tf = new Map<string, number>();
    for (const tok of t.folded) tf.set(tok, (tf.get(tok) ?? 0) + 1);
    return {
      item: d.item,
      folded: t.folded,
      tf,
      exactSet: new Set(t.exact),
      bigrams: buildBigrams(t.folded),
      titleFoldedSet: new Set(titleTok),
      len: Math.max(1, t.folded.length),
    };
  });

  const N = indexed.length;
  const avgdl = indexed.reduce((s, d) => s + d.len, 0) / Math.max(1, N);
  const k1 = 1.5;
  const b = 0.75;

  const df = new Map<string, number>();
  for (const term of qUniqueFolded) {
    let count = 0;
    for (const d of indexed) {
      if ((d.tf.get(term) ?? 0) > 0 || d.titleFoldedSet.has(term)) count++;
    }
    df.set(term, count);
  }

  const scored: { item: T; score: number }[] = [];

  for (const d of indexed) {
    let score = 0;
    let termHits = 0;
    let exactHits = 0;
    let titleHits = 0;

    for (const term of qUniqueFolded) {
      const freq = d.tf.get(term) ?? 0;
      const inTitle = d.titleFoldedSet.has(term);
      if (freq === 0 && !inTitle) continue;
      termHits++;
      const nq = df.get(term) ?? 1;
      const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
      if (freq > 0) {
        score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (d.len / Math.max(1, avgdl)))));
      }
      if (inTitle) {
        titleHits++;
        score += idf * 0.45;
      }
    }

    if (termHits === 0) continue;

    // Exact Vietnamese diacritic match bonus
    for (const ex of qExactSet) {
      if (d.exactSet.has(ex)) exactHits++;
    }
    score += exactHits * 0.18;

    // Contiguous bigram phrase boost
    let bigramHits = 0;
    for (const bg of qBigrams) {
      if (d.bigrams.has(bg)) {
        bigramHits++;
        score += 0.45;
      }
    }

    // Strict relevance gate: prevent single coincidental Vietnamese morphemes (e.g., "thành")
    // from matching multi-word out-of-source queries
    const minHitsRequired = qUniqueFolded.length >= 3 ? 2 : 1;
    const hasSpecificTokenHit = qUniqueFolded.some(
      (t) => ((d.tf.get(t) ?? 0) > 0 || d.titleFoldedSet.has(t)) && /\d/.test(t),
    );
    if (termHits < minHitsRequired && bigramHits === 0 && titleHits === 0 && !hasSpecificTokenHit) {
      continue;
    }

    if (score >= minScore) {
      scored.push({ item: d.item, score: Math.round(score * 1000) / 1000 });
    }
  }

  scored.sort((a, b2) => b2.score - a.score);
  return scored.slice(0, topK);
}

export function retrieveTopChunks(
  query: string,
  sources: StoredCustomSource[],
  topK = MAX_RAG_USER_CHUNKS,
  minScore = 0.45,
): RetrievedChunk[] {
  const safeMinScore = Math.max(0.45, Math.min(0.7, minScore));
  const enabled = sources.filter((s) => s.enabled);
  const allChunks: { item: SourceChunk; text: string; title: string }[] = [];
  for (const s of enabled) {
    for (const c of s.chunks) {
      allChunks.push({ item: c, text: c.text, title: `${s.title} ${s.subjectTag}` });
    }
  }
  const ranked = scoreBm25(query, allChunks, topK, safeMinScore);
  return ranked.map(({ item, score }) => ({
    ...item,
    score,
    citation: `[Nguồn: ${item.sourceTitle} • Đoạn #${item.chunkIndex}]`,
  }));
}

let cachedMindosKb: { id: string; title: string; text: string }[] | null = null;

function getMindosBuiltInKb(): { id: string; title: string; text: string }[] {
  if (cachedMindosKb) return cachedMindosKb;
  const items: { id: string; title: string; text: string }[] = [];

  for (const m of Object.values(METHODS)) {
    items.push({
      id: `m_${m.id}`,
      title: m.name,
      text: `${m.summary} ${m.steps.join(' ')} ${m.science.map((s) => `${s.name}: ${s.note}`).join(' ')}`,
    });
  }
  for (const b of BIASES) {
    items.push({
      id: `b_${b.id}`,
      title: `Bẫy ${b.name}`,
      text: `${b.system1} ${b.detox} ${b.detoxAction}`,
    });
  }
  items.push({
    id: 'kb_pareto',
    title: '10 Nguyên tắc Pareto 20/80',
    text: PARETO_10_PRINCIPLES.map((p) => `${p.name}: ${p.prompt}`).join(' '),
  });
  items.push({
    id: 'kb_bio_sleep',
    title: 'Giấc ngủ 90 phút & Sinh học',
    text: SLEEP_DO_6.map((s) => s.label).join('. '),
  });
  items.push({
    id: 'kb_bio_glucose',
    title: 'Hạ đỉnh Glucose & Dinh dưỡng não',
    text: GLUCOSE_6_TIPS.map((s) => s.label).join('. '),
  });
  items.push({
    id: 'kb_dm4',
    title: 'Digital Minimalism 4 cấp độ',
    text: DIGITAL_MINIMALISM_4.map((s) => `${s.title}: ${s.desc}`).join('. '),
  });

  cachedMindosKb = items;
  return items;
}

export function retrieveMindosBuiltInChunks(query: string, topK = 3): RetrievedMindosChunk[] {
  const docs = getMindosBuiltInKb().map((item) => ({ item, text: `${item.title}. ${item.text}`, title: item.title }));
  return scoreBm25(query, docs, topK, 0.5).map(({ item, score }) => ({
    ...item,
    score,
    citation: `[Kho MindOS: ${item.title}]`,
  }));
}

export function buildGroundedContext(params: {
  query: string;
  mode: GroundingMode;
  sources: StoredCustomSource[];
  includeMindosKb: boolean;
  topK?: number;
  fallbackToLeadChunks?: boolean;
  minScore?: number;
}): GroundedContext {
  const {
    query,
    mode,
    sources,
    includeMindosKb,
    topK = MAX_RAG_USER_CHUNKS,
    fallbackToLeadChunks = false,
    minScore = 0.45,
  } = params;
  const enabledSources = sources.filter((s) => s.enabled);

  // HARD GUARD: Never retrieve or inject source chunks when grounding mode is open_verify ("AI ngoài tự do").
  if (mode === 'open_verify') {
    return {
      mode,
      userChunks: [],
      mindosChunks: [],
      enabledSourceCount: enabledSources.length,
      topRetrievalScore: 0,
      formattedPromptBlock: '',
    };
  }

  const effectiveTopK = Math.max(0, Math.min(topK, MAX_RAG_USER_CHUNKS));
  let userChunks =
    enabledSources.length > 0 && effectiveTopK > 0
      ? retrieveTopChunks(query, enabledSources, effectiveTopK, minScore)
      : [];

  if (fallbackToLeadChunks && userChunks.length === 0 && enabledSources.length > 0 && effectiveTopK > 0) {
    const picked: RetrievedChunk[] = [];
    const maxChunkRounds = Math.max(...enabledSources.map((s) => s.chunks.length), 0);
    for (let round = 0; round < maxChunkRounds && picked.length < effectiveTopK; round++) {
      for (const s of enabledSources) {
        if (picked.length >= effectiveTopK) break;
        const c = s.chunks[round];
        if (!c) continue;
        picked.push({
          ...c,
          score: 1,
          citation: `[Nguồn: ${s.title} • Đoạn #${c.chunkIndex}]`,
        });
      }
    }
    userChunks = picked;
  }

  // STRICT ISOLATION: NEVER include MindOS built-in chunks in strict_user_only mode
  const mindosChunks =
    mode === 'strict_user_only' || !includeMindosKb
      ? []
      : retrieveMindosBuiltInChunks(query, MAX_MINDOS_KB_CHUNKS);

  const lines: string[] = [];
  if (userChunks.length > 0) {
    lines.push('<USER_SOURCES>');
    for (const c of userChunks) {
      const tag = mode === 'strict_user_only' ? c.citation : `[Nguồn của bạn: ${c.sourceTitle} • Đoạn #${c.chunkIndex}]`;
      lines.push(`${tag}\n${truncateToWords(c.text, MAX_RAG_CHUNK_WORDS)}`);
    }
    lines.push('</USER_SOURCES>');
  }
  if (mindosChunks.length > 0) {
    lines.push('<MINDOS_KB>');
    for (const m of mindosChunks) {
      lines.push(`${m.citation}\n${truncateToWords(m.text, MAX_MINDOS_KB_WORDS)}`);
    }
    lines.push('</MINDOS_KB>');
  }

  return {
    mode,
    userChunks,
    mindosChunks,
    enabledSourceCount: enabledSources.length,
    topRetrievalScore: userChunks.length > 0 ? userChunks[0].score : 0,
    formattedPromptBlock: lines.join('\n\n'),
  };
}

/** Extract concise excerpt snippet around matching query tokens for offline grounded responses. */
export function buildExcerptSnippet(chunkText: string, query: string, maxChars = 320): string {
  const clean = chunkText.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const qTerms = tokenizeVietnamese(query).folded;
  const lower = stripVietnameseAccents(clean);
  let bestPos = 0;
  for (const t of qTerms) {
    const idx = lower.indexOf(t);
    if (idx !== -1) {
      bestPos = Math.max(0, idx - 60);
      break;
    }
  }
  const end = Math.min(clean.length, bestPos + maxChars);
  const prefix = bestPos > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(bestPos, end).trim()}${suffix}`;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\r?\n+/g, '. ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
}

/** Deterministic offline handlers for the 4 NotebookLM Quick Study Pills. */
export function runOfflineSourceStudyAction(
  action: SourceStudyAction,
  sources: StoredCustomSource[],
): { reply: string; recallCards?: GeneratedRecallCard[] } {
  const enabled = sources.filter((s) => s.enabled);
  if (enabled.length === 0) {
    return {
      reply: 'Bạn chưa bật nguồn tài liệu nào. Hãy tick chọn ít nhất 1 nguồn trong **Kho Nguồn cá nhân** hoặc thanh nguồn phía trên.',
    };
  }

  const allChunks: RetrievedChunk[] = [];
  for (const s of enabled) {
    for (const c of s.chunks.slice(0, 3)) {
      allChunks.push({ ...c, score: 1, citation: `[Nguồn: ${s.title} • Đoạn #${c.chunkIndex}]` });
    }
  }

  if (action === 'summary_20_80') {
    const bullets: string[] = [];
    for (const c of allChunks.slice(0, 5)) {
      const sents = splitSentences(c.text);
      const lead = (sents[0] ?? c.text.slice(0, 180)).slice(0, 220);
      bullets.push(`- ${lead} ${c.citation}`);
    }
    return {
      reply: [
        `**Tóm tắt cốt lõi 20/80 từ ${enabled.length} nguồn đang bật:**`,
        ...bullets,
        '- *Mẹo ghi nhớ:* Che phần tóm tắt trên lại, tự viết ra 3 ý chính bằng lời của bạn (Active Recall).',
      ].join('\n'),
    };
  }

  if (action === 'active_recall_3') {
    const cards: GeneratedRecallCard[] = [];
    const pool = allChunks.slice(0, 6);
    for (let i = 0; i < Math.min(3, Math.max(1, pool.length)); i++) {
      const c = pool[i % pool.length];
      const sents = splitSentences(c.text);
      const fact = (sents[i % Math.max(1, sents.length)] ?? c.text).slice(0, 260);
      const words = tokenizeVietnamese(fact).exact;
      const keyword = words.slice(0, 4).join(' ') || c.sourceTitle;
      cards.push({
        front: `[${c.sourceTitle}] Theo đoạn #${c.chunkIndex}, ý cốt lõi liên quan đến "${keyword}" là gì?`,
        back: `${fact} ${c.citation}`,
        citation: c.citation,
      });
    }
    return {
      reply: [
        `**3 câu hỏi Active Recall tạo từ nguồn của bạn** (tự trả lời trước khi xem đáp án):`,
        ...cards.map((card, idx) => `${idx + 1}. **Câu ${idx + 1}:** ${card.front}\n   - *Gợi ý kiểm chứng:* ${card.citation}`),
        'Bấm nút **"Lưu 3 thẻ vào Ebbinghaus"** ngay bên dưới để đẩy vào lịch ôn 24h → 3d → 7d → 30d!',
      ].join('\n'),
      recallCards: cards,
    };
  }

  if (action === 'compare_table') {
    const rows: string[] = [];
    for (const c of allChunks.slice(0, 4)) {
      const sents = splitSentences(c.text);
      const keyIdea = (sents[0] ?? c.text).slice(0, 110).replace(/\|/g, '/');
      rows.push(`| ${c.sourceTitle} (Đoạn #${c.chunkIndex}) | ${c.subjectTag || 'Chung'} | ${keyIdea} |`);
    }
    return {
      reply: [
        '**Bảng đối chiếu nhanh các nguồn đang bật:**',
        '| Nguồn & Đoạn | Môn/Nhóm | Ý trọng tâm cần phân biệt |',
        '| --- | --- | --- |',
        ...rows,
        '- *Câu hỏi tự kiểm tra:* Hai khái niệm ở hai dòng đầu khác nhau ở điều kiện áp dụng nào?',
      ].join('\n'),
    };
  }

  // chavruta_debate
  const prompts = allChunks.slice(0, 3).map((c, idx) => {
    const snippet = buildExcerptSnippet(c.text, '', 140);
    return `- **Phản biện ${idx + 1}:** Từ ý *"${snippet}"* ${c.citation} — nếu đảo ngược một giả thiết hoặc áp dụng vào trường hợp biên thì kết luận còn đúng không?`;
  });
  return {
    reply: [
      '**Góc phản biện Chavruta dựa trên nguồn của bạn:**',
      ...prompts,
      'Hãy trả lời thử 1 câu bằng lời đơn giản (kiểm định Feynman) nhé!',
    ].join('\n'),
  };
}
