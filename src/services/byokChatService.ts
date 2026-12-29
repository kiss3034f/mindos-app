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
  runOfflineSourceStudyAction,
  STRICT_NOT_FOUND_MESSAGE,
  type GeneratedRecallCard,
  type SourceStudyAction,
  type StoredCustomSource,
} from './sourceRetrieval';

export const SESSION_KEY_STORAGE = 'mindos_session_api_key_v1';
export const LOCAL_KEY_STORAGE = 'mindos_user_api_key_v1';
export const BYOK_PREFS_STORAGE = 'mindos_byok_prefs_v1';

export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash',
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

const TAB_NAMES: Record<ChatContextTab, string> = {
  profile: 'Hồ sơ & Phác đồ 20/80',
  focus: 'Trạm Tập trung',
  practice: 'Phòng Đọc đề 4 bước',
  memory: 'Xưởng Ghi nhớ',
  errors: 'Sổ Lỗi Sai & Holdout 20%',
  lab: 'Bio-Mind Lab',
  today: 'Hôm nay',
  study: 'Phòng Học',
  progress: 'Tiến độ & Lỗi sai',
  vault: 'Kho Phương pháp',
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

/** Compact anti-cheating Socratic system prompt. NEVER includes hidden answers. */
export function buildSocraticSystemPrompt(
  state: MindState,
  activeTab: ChatContextTab,
  activeQuestion: ActiveQuestionContext | null,
  grounding?: { mode: GroundingMode; promptBlock: string },
): string {
  const cal = state.calibration;
  const pb = state.active_playbook;
  const coreName = METHODS[pb.core_strategy]?.id ?? pb.core_strategy ?? 'foundation_recall';
  const execNames = (pb.execution_techniques ?? []).slice(0, 2).join(',') || 'none';
  const bioName = pb.bio_fix || 'bio_maintain';
  const track = state.profile.track || 'THPT_TLH';

  if (grounding && grounding.mode === 'strict_user_only') {
    const strictLines = [
      'Bạn là Trợ lý Socratic & Chavruta của MindOS (tiếng Việt, súc tích).',
      'CHẾ ĐỘ CHỈ DÙNG NGUỒN NGƯỜI HỌC CHỌN (STRICT GROUNDING): CHỈ ĐƯỢC trả lời dựa trên nội dung trong thẻ <USER_SOURCES>. Tuyệt đối KHÔNG dùng kiến thức ngoài hay kiến thức nền MindOS.',
      'Mọi ý trả lời phải trích dẫn đúng định dạng: [Nguồn: <Tên nguồn> • Đoạn #<n>]. Giữ hướng dẫn Socratic không giải bài hộ.',
      `Nếu thông tin không có trong <USER_SOURCES>, BẮT BUỘC trả lời nguyên văn: "${STRICT_NOT_FOUND_MESSAGE}"`,
      grounding.promptBlock || '<USER_SOURCES>(Trống)</USER_SOURCES>',
    ];
    return strictLines.join('\n').slice(0, 4800);
  }

  const lines = [
    'Bạn là Trợ lý Socratic & Chavruta của MindOS (chỉ dùng tiếng Việt, ngắn gọn, gạch đầu dòng rõ ràng).',
    'LUẬT BẤT BIẾN: KHÔNG cho đáp án cuối hoặc viết bài hoàn chỉnh khi người học chưa tự nêu cách làm. Luôn dẫn 4 bước: (1) Khóa dữ kiện/bẫy → (2) Hỏi ngược 1-2 câu Socrates → (3) Phản biện suy luận của người học → (4) Yêu cầu tóm tắt Feynman.',
    'AN TOÀN: Từ chối kê đơn thuốc/lịch ngủ nguy hiểm; nếu thiếu dữ kiện thì nói rõ không đủ căn cứ.',
    `Hồ sơ: track=${track}, Bloom C1=${cal.level1_pct}%/C2=${cal.level2_pct}%/C3=${cal.level3_pct}%, Gap=${cal.calibration_gap}, Playbook=${coreName}|${execNames}|${bioName}, Tab=${TAB_NAMES[activeTab]}.`,
  ];

  if (activeTab === 'practice' && activeQuestion) {
    const compactStem = activeQuestion.stem.replace(/\s+/g, ' ').trim().slice(0, 220);
    lines.push(
      `Câu đang mở (Bước ${activeQuestion.step}/4, KHÔNG tiết lộ đáp án): [${activeQuestion.id}] ${activeQuestion.topic} (Cấp ${activeQuestion.bloom_level}) — "${compactStem}"`,
    );
  }

  if (grounding && grounding.promptBlock) {
    if (grounding.mode === 'combined') {
      lines.push(
        'NGUỒN ĐỐI CHIẾU: Phân biệt rõ [Nguồn của bạn: ...] và [Kho MindOS: ...]. Không trộn lẫn trích dẫn.',
        grounding.promptBlock,
      );
    } else if (grounding.mode === 'open_verify') {
      lines.push(
        'NGUỒN ƯU TIÊN: Ưu tiên trích dẫn từ nguồn người học trước. Mọi ý bổ sung ngoài nguồn phải gắn nhãn "Kiến thức mở rộng (cần đối chiếu SGK)".',
        grounding.promptBlock,
      );
    }
    return lines.join('\n').slice(0, 4800);
  }

  return lines.join('\n').slice(0, 980);
}

/** Token-saving sliding window: only the last 8 messages (4 turns). */
export function sliceMessagesWindow(messages: ChatMessage[], maxMessages = 8): ChatMessage[] {
  if (maxMessages <= 0) return [];
  return messages.slice(-maxMessages);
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
      topK: 4,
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

  // COMBINED / OPEN_VERIFY mode: prepend relevant user source excerpts when matched
  const enabled = sources.filter((s) => s.enabled);
  const combinedCtx =
    enabled.length > 0
      ? buildGroundedContext({ query: userText, mode, sources: enabled, includeMindosKb, topK: 3 })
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
    onStatus,
    fetchFn = fetch,
    signal,
    timeoutMs = CHAT_REQUEST_TIMEOUT_MS,
  } = params;
  const windowMsgs = sliceMessagesWindow(messages, 8);
  const lastUserMsg = [...windowMsgs].reverse().find((m) => m.role === 'user')?.content ?? '';

  const mode: GroundingMode = grounding?.groundingMode ?? 'combined';
  const sources = grounding?.sources ?? [];
  const includeMindosKb = grounding?.includeMindosKb ?? true;

  // One-click NotebookLM Active Recall / Summary / Compare / Chavruta actions always work cleanly offline with card payloads
  if (grounding?.studyAction && !isByokActive(cfg)) {
    const actionRes = runOfflineSourceStudyAction(grounding.studyAction, sources);
    return {
      ok: true,
      reply: actionRes.reply,
      mode: 'offline',
      generatedRecallCards: actionRes.recallCards,
    };
  }

  // Zero-Key Offline Fallback Mode
  if (!isByokActive(cfg)) {
    const reply = answerOfflineSocratic(lastUserMsg, state, activeTab, activeQuestion, grounding);
    const offlineCitations: SourceCitationPill[] =
      sources.some((s) => s.enabled) && (mode === 'strict_user_only' || mode === 'combined')
        ? buildGroundedContext({ query: lastUserMsg, mode, sources, includeMindosKb, topK: 4 }).userChunks.map((c) => ({
            sourceId: c.sourceId,
            sourceTitle: c.sourceTitle,
            chunkIndex: c.chunkIndex,
            label: `Nguồn: ${c.sourceTitle} • Đoạn #${c.chunkIndex}`,
            excerpt: buildExcerptSnippet(c.text, lastUserMsg, 260),
          }))
        : [];
    return {
      ok: true,
      reply,
      mode: 'offline',
      sourceCitations: offlineCitations.length > 0 ? offlineCitations : undefined,
    };
  }

  const groundedCtx =
    mode === 'open_verify'
      ? null
      : sources.length > 0 || mode === 'strict_user_only'
      ? buildGroundedContext({ query: lastUserMsg, mode, sources, includeMindosKb, topK: 4 })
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
      };
    }
    if ((groundedCtx?.userChunks.length ?? 0) === 0 && !grounding?.studyAction) {
      return {
        ok: true,
        reply: STRICT_NOT_FOUND_MESSAGE,
        mode: 'offline',
      };
    }
  }

  const systemPrompt = buildSocraticSystemPrompt(
    state,
    activeTab,
    activeQuestion,
    groundedCtx ? { mode, promptBlock: groundedCtx.formattedPromptBlock } : undefined,
  );

  const offlineCards =
    grounding?.studyAction === 'active_recall_3'
      ? runOfflineSourceStudyAction('active_recall_3', sources).recallCards
      : undefined;

  if (cfg.provider === 'gemini') {
    const key = cfg.apiKey.trim();
    const chain = buildGeminiFallbackChain(cfg.geminiModel); // Max 2 models
    const contents = windowMsgs.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const wantsWebSearch = Boolean(cfg.enableWebSearch) && mode !== 'strict_user_only';
    let webSearchFallbackNotice: string | undefined;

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
          generationConfig: { temperature: mode === 'strict_user_only' ? 0.15 : 0.4, maxOutputTokens: 700 },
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

      // If web search grounding is unsupported / errors, automatically retry ONCE without search tools
      if (
        wantsWebSearch &&
        result.response &&
        !result.response.ok &&
        result.response.status !== 401 &&
        result.response.status !== 403
      ) {
        webSearchFallbackNotice = 'Key/model hiện tại chưa hỗ trợ tra cứu web — đang trả lời bằng kiến thức AI sẵn có.';
        onStatus?.(webSearchFallbackNotice);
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
            const webSources = wantsWebSearch && !webSearchFallbackNotice ? extractWebSources(data) : [];
            return {
              ok: true,
              reply: text,
              mode: 'gemini',
              modelUsed: model,
              generatedRecallCards: offlineCards,
              sourceCitations: sourceCitations.length > 0 ? sourceCitations : undefined,
              webSources: webSources.length > 0 ? webSources : undefined,
              hasExternalAiSupplement: mode === 'combined' || mode === 'open_verify',
              webSearchFallbackNotice,
            };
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
          ...windowMsgs.map((m) => ({ role: m.role, content: m.content })),
        ],
        temperature: mode === 'strict_user_only' ? 0.15 : 0.4,
        max_tokens: 700,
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
    return { ok: true, reply: text, mode: 'custom', modelUsed: cfg.customModel.trim(), generatedRecallCards: offlineCards };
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
  >,
): ChatMessage {
  return { id: uid(role === 'user' ? 'cu' : 'ca'), role, content, at: new Date().toISOString(), ...extra };
}
