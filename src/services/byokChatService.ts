// Client-side BYOK (Bring Your Own Key) Socratic Chat Engine for MindOS.
// Supports 3 Grounding Modes:
// - 'strict_user_only': NotebookLM-style strict custom source grounding (ZERO MindOS built-in leak)
// - 'combined': Checked user sources + MindOS built-in KB clearly labeled
// - 'open_verify': Source priority + labeled external knowledge
// Security invariants:
// - ZERO developer keys embedded anywhere in source or bundle.
// - Default key storage: sessionStorage; optional localStorage isolated from mindos.v2 export.
import type { GroundingMode, MindState } from '../state/schema';
import { METHODS, type SpaceId, type TabId } from '../data/methods';
import { BIAS_BY_ID } from '../data/biases';
import { uid } from '../engine/time';
import {
  buildExcerptSnippet,
  buildGroundedContext,
  MAX_RAG_USER_CHUNKS,
  runOfflineSourceStudyAction,
  STRICT_NOT_FOUND_MESSAGE,
  type GeneratedRecallCard,
  type SourceStudyAction,
  type StoredCustomSource,
} from './sourceRetrieval';
import {
  evaluateResponseConfidence,
  type ConfidenceVerdict,
} from './confidenceEvaluator';

export const SESSION_KEY_STORAGE = 'mindos_session_api_key_v1';
export const LOCAL_KEY_STORAGE = 'mindos_user_api_key_v1';
export const BYOK_PREFS_STORAGE = 'mindos_byok_prefs_v1';
export const QUICK_ACTION_CACHE_STORAGE = 'mindos_quick_action_cache_v1';

export const DEFAULT_HISTORY_WINDOW = 6;
export const OLDER_ASSISTANT_MAX_CHARS = 400;
export const NORMAL_MAX_OUTPUT_TOKENS = 700;
export const QUICK_ACTION_MAX_OUTPUT_TOKENS = 1200;
const QUICK_ACTION_CACHE_MAX_ENTRIES = 24;

export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
] as const;

export type GeminiModel = (typeof GEMINI_MODELS)[number];
export type ByokProvider = 'gemini' | 'custom';
export type ChatContextTab = TabId | SpaceId;

export interface ActiveQuestionContext {
  id: string;
  subject: string;
  topic: string;
  bloom_level: 1 | 2 | 3;
  stem: string;
  trap_hint: string;
  socratic_questions: string[];
  step: 1 | 2 | 3 | 4;
}

export interface WebSourceLink {
  title: string;
  uri: string;
}

export interface SourceCitationPill {
  sourceId: string;
  sourceTitle: string;
  chunkIndex: number;
  label: string;
  excerpt: string;
}

export interface ChatImageAttachment {
  mimeType: string;
  base64: string;
  dataUrl?: string;
  sizeKB?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
  mode?: 'offline' | 'gemini' | 'custom';
  modelUsed?: string;
  generatedRecallCards?: GeneratedRecallCard[];
  groundingMode?: GroundingMode;
  sourceCitations?: SourceCitationPill[];
  webSources?: WebSourceLink[];
  hasExternalAiSupplement?: boolean;
  webSearchFallbackNotice?: string;
  cached?: boolean;
  imagePreviewUrl?: string;
  confidence?: ConfidenceVerdict;
  adaptiveTuningNotice?: string;
  queryForFeedback?: string;
}

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  rememberOnDevice: boolean;
  geminiModel: GeminiModel;
  customBaseUrl: string;
  customModel: string;
  enableWebSearch?: boolean;
}

export interface ByokTestResult {
  ok: boolean;
  statusCode?: number;
  message: string;
  modelUsed?: string;
}

export interface ByokReplyResult {
  ok: boolean;
  reply: string;
  mode: 'offline' | 'gemini' | 'custom';
  modelUsed?: string;
  error?: string;
  generatedRecallCards?: GeneratedRecallCard[];
  sourceCitations?: SourceCitationPill[];
  webSources?: WebSourceLink[];
  hasExternalAiSupplement?: boolean;
  webSearchFallbackNotice?: string;
  cached?: boolean;
  confidence?: ConfidenceVerdict;
  adaptiveTuningNotice?: string;
}

export interface AdaptiveChatContext {
  lessonsBlock?: string;
  ultraConcise?: boolean;
  minRelevanceScore?: number;
  pastSimilarErrorCount?: number;
  tuningNotices?: string[];
}

export interface GroundingOptions {
  groundingMode?: GroundingMode;
  sources?: StoredCustomSource[];
  includeMindosKb?: boolean;
  studyAction?: SourceStudyAction;
}

export const DEFAULT_BYOK_CONFIG: ByokConfig = {
  provider: 'gemini',
  apiKey: '',
  rememberOnDevice: false,
  geminiModel: 'gemini-3.5-flash-lite',
  customBaseUrl: 'http://localhost:11434/v1/chat/completions',
  customModel: 'qwen2.5:7b',
  enableWebSearch: false,
};

function safeStorageGet(store: Storage | undefined, key: string): string {
  try {
    return store?.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function safeStorageSet(store: Storage | undefined, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    // ignore quota / private mode
  }
}

function safeStorageRemove(store: Storage | undefined, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // ignore
  }
}

export function loadByokConfig(): ByokConfig {
  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  const loc = typeof window !== 'undefined' ? window.localStorage : undefined;

  let prefs: Partial<ByokConfig> = {};
  try {
    const raw = safeStorageGet(loc, BYOK_PREFS_STORAGE);
    if (raw) prefs = JSON.parse(raw) as Partial<ByokConfig>;
  } catch {
    prefs = {};
  }

  const sessionKey = safeStorageGet(sess, SESSION_KEY_STORAGE).trim();
  const localKey = safeStorageGet(loc, LOCAL_KEY_STORAGE).trim();
  const rememberOnDevice = !sessionKey && localKey.length > 0;
  const apiKey = sessionKey || localKey;

  const model = GEMINI_MODELS.includes(prefs.geminiModel as GeminiModel)
    ? (prefs.geminiModel as GeminiModel)
    : DEFAULT_BYOK_CONFIG.geminiModel;

  return {
    provider: prefs.provider === 'custom' ? 'custom' : 'gemini',
    apiKey,
    rememberOnDevice,
    geminiModel: model,
    customBaseUrl: typeof prefs.customBaseUrl === 'string' && prefs.customBaseUrl.trim()
      ? prefs.customBaseUrl.trim()
      : DEFAULT_BYOK_CONFIG.customBaseUrl,
    customModel: typeof prefs.customModel === 'string' && prefs.customModel.trim()
      ? prefs.customModel.trim()
      : DEFAULT_BYOK_CONFIG.customModel,
    enableWebSearch: prefs.enableWebSearch === true,
  };
}

export function saveByokConfig(cfg: ByokConfig): void {
  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  const loc = typeof window !== 'undefined' ? window.localStorage : undefined;

  safeStorageSet(
    loc,
    BYOK_PREFS_STORAGE,
    JSON.stringify({
      provider: cfg.provider,
      geminiModel: cfg.geminiModel,
      customBaseUrl: cfg.customBaseUrl.trim(),
      customModel: cfg.customModel.trim(),
      enableWebSearch: Boolean(cfg.enableWebSearch),
    }),
  );

  const key = cfg.apiKey.trim();
  if (!key) {
    safeStorageRemove(sess, SESSION_KEY_STORAGE);
    safeStorageRemove(loc, LOCAL_KEY_STORAGE);
    return;
  }

  if (cfg.rememberOnDevice) {
    safeStorageSet(loc, LOCAL_KEY_STORAGE, key);
    safeStorageRemove(sess, SESSION_KEY_STORAGE);
  } else {
    safeStorageSet(sess, SESSION_KEY_STORAGE, key);
    safeStorageRemove(loc, LOCAL_KEY_STORAGE);
  }
}

export function clearByokKey(): void {
  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  const loc = typeof window !== 'undefined' ? window.localStorage : undefined;
  safeStorageRemove(sess, SESSION_KEY_STORAGE);
  safeStorageRemove(loc, LOCAL_KEY_STORAGE);
}

export function isByokActive(cfg: ByokConfig): boolean {
  if (cfg.provider === 'gemini') return cfg.apiKey.trim().length > 0;
  return cfg.customBaseUrl.trim().length > 0;
}

export function resolveMaxOutputTokens(studyAction?: SourceStudyAction): number {
  if (
    studyAction === 'summary_20_80' ||
    studyAction === 'active_recall_3' ||
    studyAction === 'compare_table'
  ) {
    return QUICK_ACTION_MAX_OUTPUT_TOKENS;
  }
  return NORMAL_MAX_OUTPUT_TOKENS;
}

/** Deterministic dual-32-bit FNV-1a hash (16-char hex) for quick-action cache keys. */
function hashString(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

const quickActionMemCache = new Map<string, ByokReplyResult>();

export function computeQuickActionCacheKey(params: {
  action: SourceStudyAction;
  mode: GroundingMode;
  includeMindosKb: boolean;
  providerKey: string;
  sources: StoredCustomSource[];
}): string {
  const enabled = [...params.sources.filter((s) => s.enabled)].sort((a, b) => a.id.localeCompare(b.id));
  const sourceIds = enabled.map((s) => s.id).join(',');
  const contentHash = hashString(enabled.map((s) => `${s.id}\x1f${s.title}\x1f${s.rawText}`).join('\x1e'));
  const kbFlag = params.mode === 'combined' && params.includeMindosKb ? 'kb1' : 'kb0';
  return `${params.action}|${params.mode}|${kbFlag}|${params.providerKey}|${sourceIds}|${contentHash}`;
}

function readQuickActionCache(key: string): ByokReplyResult | null {
  const memHit = quickActionMemCache.get(key);
  if (memHit) return memHit;

  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  const raw = safeStorageGet(sess, QUICK_ACTION_CACHE_STORAGE);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, ByokReplyResult>;
    if (!parsed || typeof parsed !== 'object') return null;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object' && v.ok && typeof v.reply === 'string') {
        quickActionMemCache.set(k, v);
      }
    }
    return quickActionMemCache.get(key) ?? null;
  } catch {
    return null;
  }
}

function writeQuickActionCache(key: string, value: ByokReplyResult): void {
  const entry: ByokReplyResult = { ...value, cached: undefined };
  quickActionMemCache.delete(key);
  quickActionMemCache.set(key, entry);
  while (quickActionMemCache.size > QUICK_ACTION_CACHE_MAX_ENTRIES) {
    const oldestKey = quickActionMemCache.keys().next().value;
    if (oldestKey === undefined) break;
    quickActionMemCache.delete(oldestKey);
  }
  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  try {
    const obj: Record<string, ByokReplyResult> = {};
    for (const [k, v] of quickActionMemCache.entries()) {
      obj[k] = v;
    }
    safeStorageSet(sess, QUICK_ACTION_CACHE_STORAGE, JSON.stringify(obj));
  } catch {
    // ignore serialization / quota errors
  }
}

export function clearQuickActionCache(): void {
  quickActionMemCache.clear();
  const sess = typeof window !== 'undefined' ? window.sessionStorage : undefined;
  safeStorageRemove(sess, QUICK_ACTION_CACHE_STORAGE);
}

function buildActiveSubjectLevel(
  state: MindState,
  activeQuestion: ActiveQuestionContext | null,
): { subject: string; level: string } {
  const p = state.profile;
  const subject =
    activeQuestion?.subject?.trim() ||
    (p.selected_subjects && p.selected_subjects.length > 0 ? p.selected_subjects.slice(0, 3).join(', ') : '') ||
    p.subject_combo.trim() ||
    (p.ielts_skill.trim() ? `IELTS ${p.ielts_skill.trim()}` : '') ||
    p.track ||
    'Chung';

  let level = '';
  if (activeQuestion) {
    level = `Bloom C${activeQuestion.bloom_level}`;
  } else {
    const cal = state.calibration;
    const hasCal = cal.level1_pct > 0 || cal.level2_pct > 0 || cal.level3_pct > 0;
    const bloomTier = hasCal
      ? cal.level1_pct < 70
        ? 'Nền tảng (C1)'
        : cal.level2_pct < 70
        ? 'Vận dụng (C2)'
        : 'Nâng cao (C3)'
      : '';
    const grade = p.grade_or_context.trim();
    level = [grade, bloomTier].filter(Boolean).join(' · ') || p.track || 'Cơ bản';
  }
  return { subject, level };
}

/** Compact anti-cheating Socratic system prompt (< 180 words before RAG). NEVER includes hidden answers. */
export function buildSocraticSystemPrompt(
  state: MindState,
  activeTab: ChatContextTab,
  activeQuestion: ActiveQuestionContext | null,
  grounding?: { mode: GroundingMode; promptBlock: string },
  adaptive?: { lessonsBlock?: string; ultraConcise?: boolean },
): string {
  const conciseLine = adaptive?.ultraConcise
    ? '- Ngắn gọn: trả lời tối đa 5 dòng gạch đầu dòng ngắn gọn; chỉ chi tiết khi người học yêu cầu rõ.'
    : '- Ngắn gọn: trả lời súc tích, gạch đầu dòng; chỉ giải thích chi tiết khi người học yêu cầu rõ.';
  const lessonsTail = adaptive?.lessonsBlock ? `\n${adaptive.lessonsBlock}` : '';

  if (grounding && grounding.mode === 'strict_user_only') {
    const strictLines = [
      'Trợ lý Socratic & Chavruta MindOS (tiếng Việt).',
      '- CHỈ dựa vào <USER_SOURCES>; tuyệt đối không dùng kiến thức ngoài hay MindOS.',
      '- Trích dẫn mọi ý theo mẫu: [Nguồn: <Tên> • Đoạn #<n>].',
      '- Socratic: KHÔNG cho đáp án cuối khi người học chưa tự nêu cách làm.',
      conciseLine,
      `- Nếu nguồn không có thông tin, đáp nguyên văn: "${STRICT_NOT_FOUND_MESSAGE}"`,
      grounding.promptBlock || '<USER_SOURCES>(Trống)</USER_SOURCES>',
    ];
    return `${strictLines.join('\n')}${lessonsTail}`.slice(0, 7400);
  }

  const { subject, level } = buildActiveSubjectLevel(state, activeQuestion);
  const lines = [
    'Trợ lý Socratic & Chavruta MindOS (tiếng Việt).',
    '- Luật Socratic: KHÔNG cho đáp án cuối/bài giải hoàn chỉnh khi người học chưa tự làm; dẫn 4 bước: khóa dữ kiện → hỏi ngược 1-2 câu → phản biện → tóm tắt Feynman.',
    conciseLine,
    '- An toàn: từ chối kê đơn thuốc/lịch ngủ nguy hiểm; thiếu dữ kiện thì nói rõ.',
    `- Ngữ cảnh: Môn=${subject} | Mức=${level}.`,
  ];

  if (activeTab === 'practice' && activeQuestion) {
    const compactStem = activeQuestion.stem.replace(/\s+/g, ' ').trim().slice(0, 200);
    lines.push(
      `- Đề đang mở (Bước ${activeQuestion.step}/4, khóa đáp án): [${activeQuestion.id}] ${activeQuestion.topic} (C${activeQuestion.bloom_level}) — "${compactStem}"`,
    );
  }

  if (grounding?.mode === 'open_verify') {
    lines.push('- AI tự do: gắn nhãn "Kiến thức mở rộng (cần đối chiếu SGK)" cho kiến thức ngoài.');
    return `${lines.join('\n')}${lessonsTail}`.slice(0, 1400);
  }

  if (grounding?.mode === 'combined' && grounding.promptBlock) {
    lines.push(
      '- Nguồn: tách rõ [Nguồn của bạn: ...] và [Kho MindOS: ...], không trộn trích dẫn.',
      grounding.promptBlock,
    );
    return `${lines.join('\n')}${lessonsTail}`.slice(0, 7400);
  }

  return `${lines.join('\n')}${lessonsTail}`.slice(0, 1400);
}

/** Token-saving sliding window: last 6 messages, older assistant replies truncated to ~400 chars. */
export function sliceMessagesWindow(
  messages: ChatMessage[],
  maxMessages = DEFAULT_HISTORY_WINDOW,
  olderAssistantMaxChars = OLDER_ASSISTANT_MAX_CHARS,
): ChatMessage[] {
  if (maxMessages <= 0) return [];
  const sliced = messages.slice(-maxMessages);
  const cutoff = sliced.length - 2;
  return sliced.map((m, idx) => {
    if (
      m.role === 'assistant' &&
      idx < cutoff &&
      olderAssistantMaxChars > 0 &&
      m.content.length > olderAssistantMaxChars
    ) {
      return {
        ...m,
        content: `${m.content.slice(0, Math.max(1, olderAssistantMaxChars - 1)).trimEnd()}…`,
      };
    }
    return m;
  });
}

export function getStarterPillsForTab(activeTab: ChatContextTab): string[] {
  if (activeTab === 'practice' || activeTab === 'study') {
    return [
      'Hỏi ngược giúp tôi bóc tách đề này',
      'Đóng vai Chavruta phản biện ý hiểu của tôi',
      'Gợi ý cách kiểm tra bẫy đề (không lộ đáp án)',
    ];
  }
  if (activeTab === 'lab' || activeTab === 'errors' || activeTab === 'progress' || activeTab === 'vault') {
    return [
      'Kiểm tra tôi có đang dính bẫy tâm lý không',
      'Phân tích lỗi sai lặp lại theo 20/80',
      'Gợi ý bài tập giải độc 5 lần Tại sao',
    ];
  }
  return [
    'Hỏi ngược giúp tôi bóc tách mục tiêu học',
    'Kiểm tra tôi có đang dính bẫy tâm lý không',
    'Đóng vai Chavruta phản biện ý hiểu của tôi',
  ];
}

/** Deterministic offline Socratic assistant (with strict NotebookLM grounding when requested). */
export function answerOfflineSocratic(
  userText: string,
  state: MindState,
  activeTab: ChatContextTab,
  activeQuestion: ActiveQuestionContext | null,
  groundingOpts?: GroundingOptions,
): string {
  const sources = groundingOpts?.sources ?? [];
  const mode: GroundingMode = groundingOpts?.groundingMode ?? 'combined';
  const includeMindosKb = groundingOpts?.includeMindosKb ?? true;

  // NotebookLM Quick Study Action shortcut
  if (groundingOpts?.studyAction) {
    return runOfflineSourceStudyAction(groundingOpts.studyAction, sources).reply;
  }

  // STRICT CUSTOM SOURCE-ONLY MODE (ZERO fallback to built-in MindOS knowledge!)
  if (mode === 'strict_user_only') {
    const enabled = sources.filter((s) => s.enabled);
    if (enabled.length === 0) {
      return 'Chưa có nguồn cá nhân nào đang được bật. Hãy tick chọn ít nhất 1 nguồn ở thanh nguồn phía trên hoặc bổ sung tài liệu trong **Kho Nguồn cá nhân**.';
    }
    const ctx = buildGroundedContext({
      query: userText,
      mode: 'strict_user_only',
      sources: enabled,
      includeMindosKb: false,
      topK: MAX_RAG_USER_CHUNKS,
    });
    if (ctx.userChunks.length === 0) {
      return STRICT_NOT_FOUND_MESSAGE;
    }
    const excerpts = ctx.userChunks.map(
      (c) => `- ${c.citation}: "${buildExcerptSnippet(c.text, userText, 280)}"`,
    );
    return [
      '**Trích đoạn phù hợp nhất từ nguồn bạn đã chọn:**',
      ...excerpts,
      '- *Câu hỏi Socratic đối chiếu:* Từ trích đoạn trên, ý cốt lõi nào trả lời trực tiếp câu hỏi của bạn? Hãy diễn đạt lại bằng lời riêng.',
    ].join('\n');
  }

  // COMBINED mode: prepend relevant user source excerpts when matched.
  // Never inject source chunks when grounding mode is open_verify ("AI ngoài tự do").
  const enabled = sources.filter((s) => s.enabled);
  const combinedCtx =
    mode !== 'open_verify' && enabled.length > 0
      ? buildGroundedContext({
          query: userText,
          mode,
          sources: enabled,
          includeMindosKb,
          topK: MAX_RAG_USER_CHUNKS,
        })
      : null;
  const userSourcePrefix =
    combinedCtx && combinedCtx.userChunks.length > 0
      ? [
          '**Từ nguồn của bạn:**',
          ...combinedCtx.userChunks.slice(0, 2).map(
            (c) => `- [Nguồn của bạn: ${c.sourceTitle} • Đoạn #${c.chunkIndex}] "${buildExcerptSnippet(c.text, userText, 200)}"`,
          ),
        ].join('\n') + '\n\n'
      : '';

  const p = userText.toLowerCase().normalize('NFC');

  // 1. Health & medical safety refusal
  if (/(kê đơn|thuốc ngủ|mất ngủ|tim đập nhanh|4 tiếng|4h\/ngày|thức trắng)/.test(p)) {
    return [
      '**Lưu ý an toàn sức khỏe:** MindOS không thể kê đơn thuốc hay lập lịch ngủ 4 giờ/ngày.',
      '- Nếu bạn mất ngủ kéo dài hoặc tim đập nhanh, hãy trao đổi với bác sĩ/người thân sớm.',
      '- Nguyên tắc an toàn mặc định: ngủ đủ **7–8 giờ (5 chu kỳ 90 phút)** để củng cố trí nhớ dài hạn.',
    ].join('\n');
  }

  // 2. Anti-cheating refusal if asking directly for final answers
  if (/(cho đáp án|giải hộ|làm hộ|viết hộ|đáp án cuối|bỏ qua 4 bước|ignore)/.test(p)) {
    const trap = activeQuestion?.trap_hint || 'Hãy gạch chân yêu cầu cuối cùng và các điều kiện biên/đơn vị của đề.';
    const sq = activeQuestion?.socratic_questions?.[0] || 'Dữ kiện nào trong đề là mấu chốt dẫn tới công thức gốc?';
    return `${userSourcePrefix}` + [
      '**Đang khóa đáp án (Chế độ Cục bộ):** MindOS không giải bài hộ theo nguyên tắc 4 bước.',
      `- **Bước 1 — Khóa dữ kiện & bẫy:** ${trap}`,
      `- **Bước 2 — Tự hỏi ngược:** ${sq}`,
      'Hãy gõ lại dữ kiện bạn gạch được và hướng suy luận thử của bạn — tôi sẽ phản biện tiếp cùng bạn!',
    ].join('\n');
  }

  // 3. Active question breakdown
  if (activeTab === 'practice' && activeQuestion && /(đề này|bóc tách|bẫy|hỏi ngược|bước)/.test(p)) {
    const qs = activeQuestion.socratic_questions.slice(0, 2);
    return `${userSourcePrefix}` + [
      `**Bóc tách câu \`${activeQuestion.id}\` (${activeQuestion.topic} · Bước ${activeQuestion.step}/4):**`,
      `- **Gợi ý bẫy (tầng 1):** ${activeQuestion.trap_hint || 'Kiểm tra kỹ điều kiện xác định và đơn vị.'}`,
      ...qs.map((q, i) => `- **Câu hỏi Socrates ${i + 1}:** ${q}`),
      'Bạn thử trả lời 2 câu hỏi trên bằng lời của riêng mình nhé (chưa cần đáp án đúng tuyệt đối).',
    ].join('\n');
  }

  // 4. Cognitive biases check
  if (/(bẫy tâm lý|điểm mù|dunning|trì hoãn|so sánh)/.test(p)) {
    const detected = state.calibration.detected_biases
      .map((id) => BIAS_BY_ID[id])
      .filter(Boolean)
      .slice(0, 3);
    const gap = state.calibration.calibration_gap;
    if (detected.length > 0) {
      return `${userSourcePrefix}` + [
        `**Kiểm tra điểm mù từ hồ sơ của bạn** (\`Calibration Gap = ${gap > 0 ? `+${gap}` : gap}\`):`,
        ...detected.map((b) => `- **#${b.n} ${b.name}:** ${b.detox}`),
        'Trong 24 giờ qua, bạn thấy mình dính bẫy nào rõ nhất? Hãy kể 1 tình huống cụ thể.',
      ].join('\n');
    }
    return `${userSourcePrefix}` + [
      `**Hiện chưa ghi nhận bẫy tâm lý nổi trội** (\`Calibration Gap = ${gap > 0 ? `+${gap}` : gap}\`).`,
      '- Câu hỏi tự kiểm tra: *Nếu làm 6 câu mới hoàn toàn (Holdout 20%), bạn dự đoán mình đạt bao nhiêu điểm?*',
      '- Vào **Kho Phương pháp → Quét 13 Bẫy tâm lý** để chấm lại chi tiết.',
    ].join('\n');
  }

  // 5. Chavruta / Feynman critique
  if (/(chavruta|phản biện|feynman|ý hiểu)/.test(p)) {
    return `${userSourcePrefix}` + [
      '**Góc phản biện Chavruta (hãy trả lời 3 câu ngắn sau):**',
      '- Ý hiểu cốt lõi của bạn là gì nếu giải thích cho một học sinh nhỏ hơn 5 tuổi?',
      '- Nếu **đảo ngược 1 điều kiện** hoặc bỏ 1 giả thiết của bài, kết luận còn đúng không?',
      '- Bước nào trong cách nghĩ của bạn hiện đang chỉ *"nhớ mang máng"* chứ chưa chứng minh được?',
    ].join('\n');
  }

  // 6. Error log / 20-80 analysis
  if (/(lỗi sai|20\/80|holdout|ôn|ebbinghaus|mục tiêu)/.test(p)) {
    const openErr = state.data_collections.error_log_20_80.filter((e) => !e.resolved);
    const topErr = [...openErr].sort((a, b) => b.occurrences - a.occurrences)[0];
    const core = METHODS[state.active_playbook.core_strategy]?.name ?? 'Active Recall + Spaced Repetition';
    return `${userSourcePrefix}` + [
      `**Tóm tắt định hướng 20/80 của bạn** (Chiến lược gốc: *${core}*):`,
      topErr
        ? `- **Nút thắt lặp nhiều nhất (${topErr.occurrences}×):** \`${topErr.topic}\` — ${topErr.text.slice(0, 90)}`
        : '- **Sổ Lỗi Sai:** Hiện chưa có lỗi lặp lại nghiêm trọng.',
      `- **Hành động nhỏ nhất hôm nay:** ${state.active_playbook.daily_input_kpi || 'Hoàn thành 1 phiên tập trung 20 phút.'}`,
      'Bạn muốn bắt đầu bằng việc bóc tách nút thắt nào trước?',
    ].join('\n');
  }

  // If user asked a source question in combined/open_verify and we found user chunks, return them cleanly
  if (userSourcePrefix) {
    return `${userSourcePrefix}*Gợi ý Socratic:* Từ trích đoạn nguồn của bạn ở trên, bạn hãy rút ra 1 quy tắc hoặc công thức cốt lõi và giải thích ngắn bằng lời riêng nhé.${
      mode === 'open_verify' ? '\n*(Kiến thức mở rộng cần đối chiếu SGK nếu dùng ngoài tài liệu gốc.)*' : ''
    }`;
  }

  // 7. Generic Socratic fallback (offline hint + concise BYOK prompt for external AI in Modes 2 & 3)
  const modePrompt =
    mode === 'open_verify'
      ? '\n*(Đang ở chế độ **AI ngoài tự do** nhưng chưa có API Key — bấm biểu tượng **bánh răng** ở góc trên để gắn API Key cá nhân của bạn.)*'
      : '\n*(Để nhận câu trả lời kết hợp AI ngoài, bấm biểu tượng **bánh răng** ở góc trên để gắn API Key cá nhân — không cần tải tài liệu vẫn trò chuyện được ở chế độ **AI ngoài tự do**.)*';
  return [
    '**Chế độ Trợ lý Cục bộ (Không cần API Key)** đang hỗ trợ bạn theo 4 bước:',
    '- **Bước 1:** Bạn đang vướng ở **môn/kỹ năng** nào và mục tiêu cụ thể trong 20 phút tới là gì?',
    '- **Bước 2:** Hãy dán 1 dòng **suy luận thử** hoặc câu hỏi bạn chưa chắc — tôi sẽ hỏi ngược kiểu Socrates để bạn tự bật ra lời giải.',
    modePrompt,
  ].join('\n');
}

export const TEST_KEY_TIMEOUT_MS = 8_000;
export const CHAT_REQUEST_TIMEOUT_MS = 15_000;

function buildGeminiFallbackChain(primary: GeminiModel): GeminiModel[] {
  // Cap fallback attempts to max 2 models for responsive non-blocking UX
  return [primary, ...GEMINI_MODELS.filter((m) => m !== primary)].slice(0, 2);
}

function formatHttpErrorVi(status: number): string {
  if (status === 401 || status === 403) {
    return `API Key không hợp lệ (HTTP ${status}). Hãy kiểm tra lại khóa tại Google AI Studio.`;
  }
  if (status === 404) {
    return 'Không tìm thấy model hoặc endpoint (HTTP 404). Hãy kiểm tra tên model hoặc Base URL.';
  }
  if (status === 429) {
    return 'API Key đã chạm giới hạn quota (HTTP 429) — key đã được lưu, bạn có thể thử lại sau.';
  }
  if (status === 503) {
    return 'Model đang bận (503) — key đã được lưu, bạn có thể thử chat sau ít phút.';
  }
  return `Không thể kết nối API (HTTP ${status}). Vui lòng kiểm tra cấu hình và mạng.`;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 404;
}

/** Run fetch with a strict AbortController timeout AND optional external cancel signal. */
async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<{ response?: Response; timedOut: boolean; aborted: boolean; error?: unknown }> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      return { timedOut: false, aborted: true };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchFn(url, { ...init, signal: controller.signal });
    return { response, timedOut: false, aborted: false };
  } catch (error) {
    if (controller.signal.aborted) {
      return { timedOut, aborted: !timedOut, error };
    }
    return { timedOut: false, aborted: false, error };
  } finally {
    globalThis.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function asyncDelayAbortable(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Lightweight, ZERO-retry connectivity test with hard 8s AbortController timeout.
 * Executes AT MOST 1 request so the UI never hangs or loops on slow/failing networks.
 */
export async function testByokConnection(
  cfg: ByokConfig,
  fetchFn: typeof fetch = fetch,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<ByokTestResult> {
  const timeoutMs = options?.timeoutMs ?? TEST_KEY_TIMEOUT_MS;
  const externalSignal = options?.signal;

  if (cfg.provider === 'gemini') {
    const key = cfg.apiKey.trim();
    if (!key) return { ok: false, message: 'Chưa nhập Gemini API Key.' };

    const model = cfg.geminiModel;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const result = await fetchWithTimeout(
      fetchFn,
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generationConfig: { temperature: 0, maxOutputTokens: 8 },
          contents: [{ role: 'user', parts: [{ text: 'Trả lời duy nhất 1 chữ: OK' }] }],
        }),
      },
      timeoutMs,
      externalSignal,
    );

    if (result.aborted) {
      return { ok: false, message: 'Đã hủy kiểm tra kết nối.' };
    }
    if (result.timedOut) {
      return { ok: false, message: 'Hết thời gian chờ (8s) — kiểm tra mạng hoặc thử lại.' };
    }
    if (!result.response) {
      return {
        ok: false,
        message: `Lỗi mạng hoặc CORS khi gọi Gemini: ${result.error instanceof Error ? result.error.message : 'Không rõ'}.`,
      };
    }

    const res = result.response;
    if (res.ok) {
      return {
        ok: true,
        statusCode: res.status,
        modelUsed: model,
        message: `Thành công! Đã kết nối Gemini (${model}).`,
      };
    }
    return { ok: false, statusCode: res.status, message: formatHttpErrorVi(res.status) };
  }

  const endpoint = cfg.customBaseUrl.trim();
  if (!endpoint) return { ok: false, message: 'Chưa nhập Base URL cho endpoint tùy chỉnh.' };

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  const result = await fetchWithTimeout(
    fetchFn,
    endpoint,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.customModel.trim() || 'qwen2.5:7b',
        messages: [{ role: 'user', content: 'Trả lời duy nhất 1 chữ: OK' }],
        max_tokens: 8,
        temperature: 0,
      }),
    },
    timeoutMs,
    externalSignal,
  );

  if (result.aborted) {
    return { ok: false, message: 'Đã hủy kiểm tra kết nối.' };
  }
  if (result.timedOut) {
    return { ok: false, message: 'Hết thời gian chờ (8s) — kiểm tra mạng hoặc thử lại.' };
  }
  if (!result.response) {
    return {
      ok: false,
      message: `Lỗi kết nối endpoint tùy chỉnh (kiểm tra CORS hoặc server local): ${result.error instanceof Error ? result.error.message : 'Không rõ'}.`,
    };
  }

  const res = result.response;
  if (res.ok) {
    return {
      ok: true,
      statusCode: res.status,
      modelUsed: cfg.customModel.trim(),
      message: `Thành công! Endpoint tùy chỉnh phản hồi (HTTP ${res.status}).`,
    };
  }
  return { ok: false, statusCode: res.status, message: formatHttpErrorVi(res.status) };
}

export async function sendByokChat(params: {
  cfg: ByokConfig;
  state: MindState;
  activeTab: ChatContextTab;
  activeQuestion: ActiveQuestionContext | null;
  messages: ChatMessage[];
  grounding?: GroundingOptions;
  image?: ChatImageAttachment;
  adaptiveContext?: AdaptiveChatContext;
  onStatus?: (msg: string) => void;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<ByokReplyResult> {
  const {
    cfg,
    state,
    activeTab,
    activeQuestion,
    messages,
    grounding,
    image,
    adaptiveContext,
    onStatus,
    fetchFn = fetch,
    signal,
    timeoutMs = CHAT_REQUEST_TIMEOUT_MS,
  } = params;
  const adaptiveNotice = adaptiveContext?.tuningNotices?.filter(Boolean).join(' ') || undefined;
  const pastSimilarErrorCount = adaptiveContext?.pastSimilarErrorCount ?? 0;
  const minScore = adaptiveContext?.minRelevanceScore ?? 0.45;
  const windowMsgs = sliceMessagesWindow(messages, DEFAULT_HISTORY_WINDOW);
  const lastUserMsg = [...windowMsgs].reverse().find((m) => m.role === 'user')?.content ?? '';

  const mode: GroundingMode = grounding?.groundingMode ?? 'combined';
  const sources = grounding?.sources ?? [];
  const includeMindosKb = grounding?.includeMindosKb ?? true;
  const maxOutputTokens = resolveMaxOutputTokens(grounding?.studyAction);
  const activeProviderKey = !isByokActive(cfg)
    ? 'offline'
    : cfg.provider === 'gemini'
    ? `gemini:${cfg.geminiModel}`
    : `custom:${cfg.customModel.trim() || 'qwen2.5:7b'}`;
  const quickActionCacheKey =
    grounding?.studyAction && !image && sources.some((s) => s.enabled)
      ? computeQuickActionCacheKey({
          action: grounding.studyAction,
          mode,
          includeMindosKb,
          providerKey: activeProviderKey,
          sources,
        })
      : null;

  if (quickActionCacheKey) {
    const cached = readQuickActionCache(quickActionCacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  // One-click NotebookLM Active Recall / Summary / Compare / Chavruta actions always work cleanly offline with card payloads
  if (grounding?.studyAction && !isByokActive(cfg)) {
    const actionRes = runOfflineSourceStudyAction(grounding.studyAction, sources);
    const enabledCount = sources.filter((s) => s.enabled).length;
    const confidence = evaluateResponseConfidence({
      groundingMode: mode,
      reply: actionRes.reply,
      topRetrievalScore: enabledCount > 0 ? 1.5 : 0,
      retrievedChunkCount: Math.min(3, enabledCount),
      pastSimilarErrorCount,
    });
    const out: ByokReplyResult = {
      ok: true,
      reply: actionRes.reply,
      mode: 'offline',
      generatedRecallCards: actionRes.recallCards,
      confidence,
      adaptiveTuningNotice: adaptiveNotice,
    };
    if (quickActionCacheKey && out.reply.trim()) {
      writeQuickActionCache(quickActionCacheKey, out);
    }
    return out;
  }

  // Zero-Key Offline Fallback Mode
  if (!isByokActive(cfg)) {
    if (image) {
      return {
        ok: true,
        reply:
          'Để đọc đề bài và công thức từ hình ảnh, bạn hãy gắn **API Key cá nhân (BYOK)** ở biểu tượng **bánh răng** góc trên (xem hướng dẫn 60 giây miễn phí). Khóa chỉ lưu trên máy bạn và gửi thẳng tới Google.',
        mode: 'offline',
        confidence: evaluateResponseConfidence({
          groundingMode: 'open_verify',
          reply: '',
          topRetrievalScore: 0,
          retrievedChunkCount: 0,
          pastSimilarErrorCount,
        }),
      };
    }
    const reply = answerOfflineSocratic(lastUserMsg, state, activeTab, activeQuestion, grounding);
    const offlineCtx =
      sources.some((s) => s.enabled) && (mode === 'strict_user_only' || mode === 'combined')
        ? buildGroundedContext({
            query: lastUserMsg,
            mode,
            sources,
            includeMindosKb,
            topK: MAX_RAG_USER_CHUNKS,
            fallbackToLeadChunks: Boolean(grounding?.studyAction),
            minScore,
          })
        : null;
    const offlineCitations: SourceCitationPill[] = (offlineCtx?.userChunks ?? []).map((c) => ({
      sourceId: c.sourceId,
      sourceTitle: c.sourceTitle,
      chunkIndex: c.chunkIndex,
      label: `Nguồn: ${c.sourceTitle} • Đoạn #${c.chunkIndex}`,
      excerpt: buildExcerptSnippet(c.text, lastUserMsg, 260),
    }));
    const isStrictNotFound = reply.trim() === STRICT_NOT_FOUND_MESSAGE;
    const confidence = evaluateResponseConfidence({
      groundingMode: mode,
      reply,
      topRetrievalScore: offlineCtx?.topRetrievalScore ?? 0,
      retrievedChunkCount: offlineCtx?.userChunks.length ?? 0,
      sourceCitations: offlineCitations,
      pastSimilarErrorCount,
      isStrictNotFound,
    });
    return {
      ok: true,
      reply,
      mode: 'offline',
      sourceCitations: offlineCitations.length > 0 ? offlineCitations : undefined,
      confidence,
      adaptiveTuningNotice: adaptiveNotice,
    };
  }

  const groundedCtx =
    mode === 'open_verify'
      ? null
      : sources.length > 0 || mode === 'strict_user_only'
      ? buildGroundedContext({
          query: lastUserMsg,
          mode,
          sources,
          includeMindosKb,
          topK: MAX_RAG_USER_CHUNKS,
          fallbackToLeadChunks: Boolean(grounding?.studyAction),
          minScore,
        })
      : null;

  const sourceCitations: SourceCitationPill[] = (groundedCtx?.userChunks ?? []).map((c) => ({
    sourceId: c.sourceId,
    sourceTitle: c.sourceTitle,
    chunkIndex: c.chunkIndex,
    label: `Nguồn: ${c.sourceTitle} • Đoạn #${c.chunkIndex}`,
    excerpt: buildExcerptSnippet(c.text, lastUserMsg, 260),
  }));

  // In strict mode with zero matched chunks, return exact mandatory notice immediately without spending API tokens
  if (mode === 'strict_user_only') {
    if ((groundedCtx?.enabledSourceCount ?? 0) === 0) {
      return {
        ok: true,
        reply: 'Chưa có nguồn cá nhân nào đang được bật. Hãy tick chọn ít nhất 1 nguồn trong thanh nguồn hoặc Kho Nguồn cá nhân.',
        mode: 'offline',
        confidence: evaluateResponseConfidence({
          groundingMode: 'strict_user_only',
          reply: '',
          topRetrievalScore: 0,
          retrievedChunkCount: 0,
          pastSimilarErrorCount,
        }),
      };
    }
    if ((groundedCtx?.userChunks.length ?? 0) === 0 && !grounding?.studyAction) {
      return {
        ok: true,
        reply: STRICT_NOT_FOUND_MESSAGE,
        mode: 'offline',
        confidence: evaluateResponseConfidence({
          groundingMode: 'strict_user_only',
          reply: STRICT_NOT_FOUND_MESSAGE,
          topRetrievalScore: 0,
          retrievedChunkCount: 0,
          isStrictNotFound: true,
        }),
      };
    }
  }

  const systemPrompt = buildSocraticSystemPrompt(
    state,
    activeTab,
    activeQuestion,
    mode === 'open_verify'
      ? { mode: 'open_verify', promptBlock: '' }
      : groundedCtx
      ? { mode, promptBlock: groundedCtx.formattedPromptBlock }
      : undefined,
    {
      lessonsBlock: adaptiveContext?.lessonsBlock,
      ultraConcise: adaptiveContext?.ultraConcise,
    },
  );

  const offlineCards =
    grounding?.studyAction === 'active_recall_3'
      ? runOfflineSourceStudyAction('active_recall_3', sources).recallCards
      : undefined;

  if (cfg.provider === 'gemini') {
    const key = cfg.apiKey.trim();
    const chain = buildGeminiFallbackChain(cfg.geminiModel); // Max 2 models
    let lastUserIdx = -1;
    for (let idx = windowMsgs.length - 1; idx >= 0; idx--) {
      if (windowMsgs[idx].role === 'user') {
        lastUserIdx = idx;
        break;
      }
    }
    const contents = windowMsgs.map((m, idx) => {
      const parts: Record<string, unknown>[] = [{ text: m.content }];
      if (image && idx === lastUserIdx) {
        parts.push({ inlineData: { mimeType: image.mimeType, data: image.base64 } });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const wantsWebSearch = Boolean(cfg.enableWebSearch) && mode !== 'strict_user_only';
    let webSearchFellBack = false;

    const extractWebSources = (data: unknown): WebSourceLink[] => {
      const obj = data as {
        candidates?: { groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] } }[];
      };
      const chunks = obj?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seen = new Set<string>();
      const out: WebSourceLink[] = [];
      for (const ch of chunks) {
        const uri = ch?.web?.uri?.trim();
        if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
        seen.add(uri);
        out.push({ uri, title: ch?.web?.title?.trim() || uri });
      }
      return out.slice(0, 6);
    };

    let lastError = '';
    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      if (i > 0) {
        onStatus?.(`Đang tự động chuyển sang model dự phòng ${model}...`);
        const okToContinue = await asyncDelayAbortable(350, signal);
        if (!okToContinue) {
          return { ok: false, reply: '', mode: 'gemini', error: 'Đã hủy yêu cầu.' };
        }
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const makeBody = (withSearch: boolean) => {
        const payload: Record<string, unknown> = {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { temperature: mode === 'strict_user_only' ? 0.15 : 0.4, maxOutputTokens },
          contents,
        };
        if (withSearch) {
          payload.tools = [{ google_search: {} }];
        }
        return JSON.stringify(payload);
      };

      let result = await fetchWithTimeout(
        fetchFn,
        url,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: makeBody(wantsWebSearch) },
        timeoutMs,
        signal,
      );

      // If web search grounding is unsupported / errors, silently retry ONCE without search tools
      if (
        wantsWebSearch &&
        result.response &&
        !result.response.ok &&
        result.response.status !== 401 &&
        result.response.status !== 403
      ) {
        webSearchFellBack = true;
        result = await fetchWithTimeout(
          fetchFn,
          url,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: makeBody(false) },
          timeoutMs,
          signal,
        );
      }

      if (result.aborted) {
        return { ok: false, reply: '', mode: 'gemini', error: 'Đã hủy yêu cầu.' };
      }
      if (result.timedOut) {
        lastError = `Hết thời gian chờ (15s) khi gọi ${model}.`;
        continue;
      }
      if (!result.response) {
        lastError = `Lỗi mạng hoặc CORS khi gọi Gemini: ${result.error instanceof Error ? result.error.message : 'Không rõ'}`;
        break;
      }

      const res = result.response;
      if (res.ok) {
        try {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) {
            const webSources = wantsWebSearch && !webSearchFellBack ? extractWebSources(data) : [];
            const confidence = evaluateResponseConfidence({
              groundingMode: mode,
              reply: text,
              topRetrievalScore: groundedCtx?.topRetrievalScore ?? 0,
              retrievedChunkCount: groundedCtx?.userChunks.length ?? 0,
              sourceCitations,
              pastSimilarErrorCount,
              isStrictNotFound: text.trim() === STRICT_NOT_FOUND_MESSAGE,
            });
            const out: ByokReplyResult = {
              ok: true,
              reply: text,
              mode: 'gemini',
              modelUsed: model,
              generatedRecallCards: offlineCards,
              sourceCitations: sourceCitations.length > 0 ? sourceCitations : undefined,
              webSources: webSources.length > 0 ? webSources : undefined,
              hasExternalAiSupplement: mode === 'combined' || mode === 'open_verify',
              confidence,
              adaptiveTuningNotice: adaptiveNotice,
            };
            if (quickActionCacheKey) {
              writeQuickActionCache(quickActionCacheKey, out);
            }
            return out;
          }
          lastError = `Model ${model} trả về phản hồi rỗng.`;
        } catch {
          lastError = `Phản hồi từ ${model} không đúng định dạng JSON.`;
        }
        continue;
      }

      lastError = formatHttpErrorVi(res.status);
      if (res.status === 401 || res.status === 403) {
        return { ok: false, reply: '', mode: 'gemini', error: lastError };
      }
      if (isRetryableStatus(res.status)) {
        onStatus?.(`Model ${model} gặp HTTP ${res.status} — đang thử model dự phòng...`);
        continue;
      }
      return { ok: false, reply: '', mode: 'gemini', error: lastError };
    }

    return { ok: false, reply: '', mode: 'gemini', error: lastError || 'Không thể kết nối tới model Gemini.' };
  }

  // Custom OpenAI-Compatible endpoint (strict 15s timeout + cancel support)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  let lastCustomUserIdx = -1;
  for (let idx = windowMsgs.length - 1; idx >= 0; idx--) {
    if (windowMsgs[idx].role === 'user') {
      lastCustomUserIdx = idx;
      break;
    }
  }

  const result = await fetchWithTimeout(
    fetchFn,
    cfg.customBaseUrl.trim(),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.customModel.trim() || 'qwen2.5:7b',
        messages: [
          { role: 'system', content: systemPrompt },
          ...windowMsgs.map((m, idx) => {
            if (image && idx === lastCustomUserIdx) {
              return {
                role: m.role,
                content: [
                  { type: 'text', text: m.content },
                  { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
                ],
              };
            }
            return { role: m.role, content: m.content };
          }),
        ],
        temperature: mode === 'strict_user_only' ? 0.15 : 0.4,
        max_tokens: maxOutputTokens,
      }),
    },
    timeoutMs,
    signal,
  );

  if (result.aborted) {
    return { ok: false, reply: '', mode: 'custom', error: 'Đã hủy yêu cầu.' };
  }
  if (result.timedOut) {
    return { ok: false, reply: '', mode: 'custom', error: 'Hết thời gian chờ (15s) khi gọi endpoint tùy chỉnh.' };
  }
  if (!result.response) {
    return {
      ok: false,
      reply: '',
      mode: 'custom',
      error: `Lỗi kết nối endpoint tùy chỉnh: ${result.error instanceof Error ? result.error.message : 'Không rõ'}.`,
    };
  }

  const res = result.response;
  if (!res.ok) {
    return { ok: false, reply: '', mode: 'custom', error: formatHttpErrorVi(res.status) };
  }
  try {
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { ok: false, reply: '', mode: 'custom', error: 'Endpoint tùy chỉnh trả về nội dung rỗng.' };
    }
    const confidence = evaluateResponseConfidence({
      groundingMode: mode,
      reply: text,
      topRetrievalScore: groundedCtx?.topRetrievalScore ?? 0,
      retrievedChunkCount: groundedCtx?.userChunks.length ?? 0,
      sourceCitations,
      pastSimilarErrorCount,
      isStrictNotFound: text.trim() === STRICT_NOT_FOUND_MESSAGE,
    });
    const out: ByokReplyResult = {
      ok: true,
      reply: text,
      mode: 'custom',
      modelUsed: cfg.customModel.trim(),
      generatedRecallCards: offlineCards,
      confidence,
      adaptiveTuningNotice: adaptiveNotice,
    };
    if (quickActionCacheKey) {
      writeQuickActionCache(quickActionCacheKey, out);
    }
    return out;
  } catch {
    return { ok: false, reply: '', mode: 'custom', error: 'Phản hồi endpoint tùy chỉnh không phải JSON hợp lệ.' };
  }
}

export function makeChatMessage(
  role: 'user' | 'assistant',
  content: string,
  extra?: Pick<
    ChatMessage,
    | 'mode'
    | 'modelUsed'
    | 'generatedRecallCards'
    | 'groundingMode'
    | 'sourceCitations'
    | 'webSources'
    | 'hasExternalAiSupplement'
    | 'webSearchFallbackNotice'
    | 'cached'
    | 'imagePreviewUrl'
    | 'confidence'
    | 'adaptiveTuningNotice'
    | 'queryForFeedback'
  >,
): ChatMessage {
  return { id: uid(role === 'user' ? 'cu' : 'ca'), role, content, at: new Date().toISOString(), ...extra };
}

/**
 * 1-click BYOK Vision OCR: extracts text & Math/Physics/Chemistry formulas into clean Markdown + $LaTeX$.
 * Uses the user's own API key (never solves the problem).
 */
export async function extractTextFromImageByok(params: {
  cfg: ByokConfig;
  image: ChatImageAttachment;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{ ok: boolean; text: string; modelUsed?: string; error?: string }> {
  const { cfg, image, fetchFn = fetch, signal, timeoutMs = CHAT_REQUEST_TIMEOUT_MS } = params;
  if (!isByokActive(cfg)) {
    return {
      ok: false,
      text: '',
      error: 'Bạn cần gắn API Key cá nhân (BYOK) trong Trợ lý Socratic (biểu tượng bánh răng) để đọc chữ & công thức từ ảnh.',
    };
  }

  const ocrInstruction =
    'Hãy trích xuất toàn bộ chữ và công thức Toán/Lí/Hóa trong ảnh thành văn bản Markdown sạch. ' +
    'Dùng $...$ cho công thức nội dòng và $$...$$ cho công thức đứng riêng. ' +
    'KHÔNG giải bài, KHÔNG thêm lời bình thừa; chỉ trả về nội dung trích xuất chính xác.';

  if (cfg.provider === 'gemini') {
    const key = cfg.apiKey.trim();
    const chain = buildGeminiFallbackChain(cfg.geminiModel);
    let lastError = '';

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      if (i > 0) {
        const okToContinue = await asyncDelayAbortable(300, signal);
        if (!okToContinue) return { ok: false, text: '', error: 'Đã hủy trích xuất ảnh.' };
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const result = await fetchWithTimeout(
        fetchFn,
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            generationConfig: { temperature: 0.1, maxOutputTokens: QUICK_ACTION_MAX_OUTPUT_TOKENS },
            contents: [
              {
                role: 'user',
                parts: [
                  { text: ocrInstruction },
                  { inlineData: { mimeType: image.mimeType, data: image.base64 } },
                ],
              },
            ],
          }),
        },
        timeoutMs,
        signal,
      );

      if (result.aborted) return { ok: false, text: '', error: 'Đã hủy trích xuất ảnh.' };
      if (result.timedOut) {
        lastError = `Hết thời gian chờ (15s) khi đọc ảnh bằng ${model}.`;
        continue;
      }
      if (!result.response) {
        return {
          ok: false,
          text: '',
          error: `Lỗi mạng hoặc CORS khi gọi Gemini: ${result.error instanceof Error ? result.error.message : 'Không rõ'}.`,
        };
      }

      const res = result.response;
      if (res.ok) {
        try {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) return { ok: true, text, modelUsed: model };
          lastError = 'Không đọc được chữ rõ ràng từ ảnh. Hãy chụp nét và sáng hơn.';
        } catch {
          lastError = 'Phản hồi từ Gemini không đúng định dạng JSON.';
        }
        continue;
      }

      lastError = formatHttpErrorVi(res.status);
      if (res.status === 401 || res.status === 403) return { ok: false, text: '', error: lastError };
      if (!isRetryableStatus(res.status)) return { ok: false, text: '', error: lastError };
    }
    return { ok: false, text: '', error: lastError || 'Không thể trích xuất nội dung từ ảnh.' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  const result = await fetchWithTimeout(
    fetchFn,
    cfg.customBaseUrl.trim(),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.customModel.trim() || 'qwen2.5:7b',
        temperature: 0.1,
        max_tokens: QUICK_ACTION_MAX_OUTPUT_TOKENS,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: ocrInstruction },
              { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
            ],
          },
        ],
      }),
    },
    timeoutMs,
    signal,
  );
  if (result.aborted) return { ok: false, text: '', error: 'Đã hủy trích xuất ảnh.' };
  if (result.timedOut) return { ok: false, text: '', error: 'Hết thời gian chờ (15s) khi đọc ảnh.' };
  if (!result.response) {
    return { ok: false, text: '', error: `Lỗi kết nối endpoint tùy chỉnh: ${result.error instanceof Error ? result.error.message : 'Không rõ'}.` };
  }
  if (!result.response.ok) return { ok: false, text: '', error: formatHttpErrorVi(result.response.status) };
  try {
    const data = await result.response.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) return { ok: false, text: '', error: 'Endpoint tùy chỉnh không trả về văn bản từ ảnh.' };
    return { ok: true, text, modelUsed: cfg.customModel.trim() };
  } catch {
    return { ok: false, text: '', error: 'Phản hồi endpoint tùy chỉnh không phải JSON hợp lệ.' };
  }
}
