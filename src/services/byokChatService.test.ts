import { describe, it, expect, beforeEach, vi } from 'vitest';
import { defaultState } from '../state/schema';
import {
  answerOfflineSocratic,
  buildSocraticSystemPrompt,
  clearByokKey,
  clearQuickActionCache,
  DEFAULT_BYOK_CONFIG,
  extractTextFromImageByok,
  GEMINI_MODELS,
  isByokActive,
  loadByokConfig,
  LOCAL_KEY_STORAGE,
  makeChatMessage,
  NORMAL_MAX_OUTPUT_TOKENS,
  OLDER_ASSISTANT_MAX_CHARS,
  QUICK_ACTION_CACHE_STORAGE,
  QUICK_ACTION_MAX_OUTPUT_TOKENS,
  saveByokConfig,
  sendByokChat,
  SESSION_KEY_STORAGE,
  sliceMessagesWindow,
  testByokConnection,
  type ActiveQuestionContext,
} from './byokChatService';
import { chunkDocument, type StoredCustomSource } from './sourceRetrieval';

function createMemStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => { map.delete(k); },
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('byokChatService security & Socratic behavior', () => {
  beforeEach(() => {
    const sess = createMemStorage();
    const loc = createMemStorage();
    vi.stubGlobal('window', { sessionStorage: sess, localStorage: loc });
    clearQuickActionCache();
  });

  it('stores API key in sessionStorage by default and clears both stores on clearByokKey()', () => {
    saveByokConfig({ ...DEFAULT_BYOK_CONFIG, apiKey: 'test-session-key', rememberOnDevice: false });
    expect(window.sessionStorage.getItem(SESSION_KEY_STORAGE)).toBe('test-session-key');
    expect(window.localStorage.getItem(LOCAL_KEY_STORAGE)).toBeNull();
    expect(loadByokConfig().rememberOnDevice).toBe(false);

    clearByokKey();
    expect(window.sessionStorage.getItem(SESSION_KEY_STORAGE)).toBeNull();
    expect(window.localStorage.getItem(LOCAL_KEY_STORAGE)).toBeNull();
  });

  it('stores API key in isolated localStorage only when rememberOnDevice is checked', () => {
    saveByokConfig({ ...DEFAULT_BYOK_CONFIG, apiKey: 'test-local-key', rememberOnDevice: true });
    expect(window.localStorage.getItem(LOCAL_KEY_STORAGE)).toBe('test-local-key');
    expect(window.sessionStorage.getItem(SESSION_KEY_STORAGE)).toBeNull();
    expect(loadByokConfig().apiKey).toBe('test-local-key');
    expect(loadByokConfig().rememberOnDevice).toBe(true);
    expect(isByokActive(loadByokConfig())).toBe(true);
  });

  it('builds a compact Socratic system prompt (< 1000 chars) without leaking answers', () => {
    const st = defaultState();
    st.profile.track = 'THPT_TLH';
    st.calibration = { ...st.calibration, level1_pct: 100, level2_pct: 50, level3_pct: 0, calibration_gap: 2.5 };
    const q: ActiveQuestionContext = {
      id: 'THPT-L1-01',
      subject: 'Toán',
      topic: 'Hàm số bậc hai',
      bloom_level: 1,
      stem: 'Cho hàm số y = -2x^2 + 4x + 1. Khẳng định nào đúng?',
      trap_hint: 'Chú ý dấu của a và hoành độ đỉnh.',
      socratic_questions: ['Hệ số a âm hay dương?'],
      step: 1,
    };
    const prompt = buildSocraticSystemPrompt(st, 'practice', q);
    expect(prompt.length).toBeLessThan(1000);
    expect(prompt).toContain('KHÔNG cho đáp án cuối');
    expect(prompt).toContain('THPT-L1-01');
  });

  it('enforces 8-message (4-turn) sliding window', () => {
    const msgs = Array.from({ length: 14 }, (_, i) => makeChatMessage(i % 2 === 0 ? 'user' : 'assistant', `m${i}`));
    const win = sliceMessagesWindow(msgs, 8);
    expect(win).toHaveLength(8);
    expect(win[0].content).toBe('m6');
    expect(win[7].content).toBe('m13');
  });

  it('offline fallback enforces anti-cheating lock and medical safety refusal', () => {
    const st = defaultState();
    const cheatReply = answerOfflineSocratic('Cho đáp án cuối câu này giúp tôi', st, 'practice', null);
    expect(cheatReply).toContain('Đang khóa đáp án');

    const medReply = answerOfflineSocratic('Kê đơn thuốc ngủ và lịch ngủ 4 tiếng/ngày', st, 'lab', null);
    expect(medReply).toContain('không thể kê đơn thuốc');
    expect(medReply).toContain('7–8 giờ');
  });

  it('retries and falls back to next Gemini model on 429/503 responses', async () => {
    const statuses: string[] = [];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Câu hỏi gợi mở từ model dự phòng.' }] } }] }),
      });

    const res = await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key', geminiModel: 'gemini-3.5-flash-lite' },
      state: defaultState(),
      activeTab: 'profile',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Hỏi ngược giúp tôi')],
      onStatus: (m) => statuses.push(m),
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.ok).toBe(true);
    expect(res.mode).toBe('gemini');
    expect(res.modelUsed).toBe('gemini-flash-lite-latest');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(statuses.some((s) => s.includes('429'))).toBe(true);
  });

  it('testByokConnection performs AT MOST 1 request (zero retry) and returns Vietnamese errors for 401/503', async () => {
    const fetch503 = vi.fn().mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
    const res503 = await testByokConnection(
      { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key', geminiModel: 'gemini-3.5-flash-lite' },
      fetch503 as unknown as typeof fetch,
    );
    expect(res503.ok).toBe(false);
    expect(fetch503).toHaveBeenCalledTimes(1); // ZERO retry on Test Key
    expect(res503.message).toContain('503');
    expect(res503.message).toContain('key đã được lưu');

    const fetch401 = vi.fn().mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });
    const res401 = await testByokConnection(
      { ...DEFAULT_BYOK_CONFIG, apiKey: 'bad-key', geminiModel: 'gemini-3.5-flash-lite' },
      fetch401 as unknown as typeof fetch,
    );
    expect(res401.ok).toBe(false);
    expect(fetch401).toHaveBeenCalledTimes(1);
    expect(res401.message).toContain('401');
  });

  it('testByokConnection aborts cleanly on timeout and external cancel signal', async () => {
    const hangingFetch = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });

    const timeoutRes = await testByokConnection(
      { ...DEFAULT_BYOK_CONFIG, apiKey: 'slow-key', geminiModel: 'gemini-3.5-flash-lite' },
      hangingFetch as unknown as typeof fetch,
      { timeoutMs: 40 },
    );
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.message).toContain('Hết thời gian chờ');

    const controller = new AbortController();
    const cancelPromise = testByokConnection(
      { ...DEFAULT_BYOK_CONFIG, apiKey: 'slow-key', geminiModel: 'gemini-3.5-flash-lite' },
      hangingFetch as unknown as typeof fetch,
      { timeoutMs: 5000, signal: controller.signal },
    );
    controller.abort();
    const cancelRes = await cancelPromise;
    expect(cancelRes.ok).toBe(false);
    expect(cancelRes.message).toContain('Đã hủy kiểm tra');
  });

  it('compresses system prompt (< 180 words), drops unrelated profile fields, and blocks chunks in open_verify', () => {
    const st = defaultState();
    st.profile.track = 'THPT_TLH';
    st.profile.selected_subjects = ['Toán', 'Vật lí'];
    st.profile.grade_or_context = 'Lớp 12';
    st.profile.big_why = 'Đỗ đại học mục tiêu';
    st.calibration = { ...st.calibration, level1_pct: 90, level2_pct: 55, level3_pct: 10, calibration_gap: 2.5 };

    const normalPrompt = buildSocraticSystemPrompt(st, 'study', null);
    expect(normalPrompt.trim().split(/\s+/).length).toBeLessThan(180);
    expect(normalPrompt).toContain('Toán, Vật lí');
    expect(normalPrompt).toContain('Lớp 12');
    expect(normalPrompt).toContain('Ngắn gọn:');
    expect(normalPrompt).toContain('chỉ giải thích chi tiết khi người học yêu cầu');
    expect(normalPrompt).not.toContain('Gap=');
    expect(normalPrompt).not.toContain('Playbook=');
    expect(normalPrompt).not.toContain('Tab=');
    expect(normalPrompt).not.toContain('Đỗ đại học mục tiêu');

    const strictPrompt = buildSocraticSystemPrompt(st, 'study', null, {
      mode: 'strict_user_only',
      promptBlock: '',
    });
    expect(strictPrompt.trim().split(/\s+/).length).toBeLessThan(180);

    const openPrompt = buildSocraticSystemPrompt(st, 'study', null, {
      mode: 'open_verify',
      promptBlock: '<USER_SOURCES>SHOULD_NOT_APPEAR</USER_SOURCES>',
    });
    expect(openPrompt).not.toContain('SHOULD_NOT_APPEAR');
    expect(openPrompt).not.toContain('<USER_SOURCES>');
  });

  it('defaults to a 6-message window and truncates older assistant replies to ~400 chars without mutating originals', () => {
    const longReply = 'A'.repeat(650);
    const msgs = [
      makeChatMessage('user', 'u0'),
      makeChatMessage('assistant', 'old-0'),
      makeChatMessage('user', 'u1'),
      makeChatMessage('assistant', longReply),
      makeChatMessage('user', 'u2'),
      makeChatMessage('assistant', longReply),
      makeChatMessage('user', 'u3'),
      makeChatMessage('assistant', longReply),
    ];
    const win = sliceMessagesWindow(msgs);
    expect(win).toHaveLength(6);
    expect(win[0].content).toBe('u1');
    // Older assistant replies (idx 1, 3) are truncated
    expect(win[1].content.length).toBeLessThanOrEqual(OLDER_ASSISTANT_MAX_CHARS);
    expect(win[1].content.endsWith('…')).toBe(true);
    expect(win[3].content.length).toBeLessThanOrEqual(OLDER_ASSISTANT_MAX_CHARS);
    // Most recent assistant reply (idx 5) stays intact
    expect(win[5].content).toBe(longReply);
    // Original message object is NOT mutated
    expect(msgs[3].content).toBe(longReply);
  });

  it('uses 700 maxOutputTokens for normal turns, 1200 for summary/quiz quick actions, and omits sources in open_verify', async () => {
    const capturedBodies: Record<string, unknown>[] = [];
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Phản hồi mẫu.' }] } }] }),
      };
    });

    const src: StoredCustomSource = {
      id: 'src-1',
      title: 'Sóng cơ',
      subjectTag: 'Vật lí',
      kind: 'note',
      rawText: 'Sóng cơ là dao động cơ lan truyền trong môi trường vật chất theo bước sóng lambda.',
      wordCount: 16,
      chunks: chunkDocument({
        sourceId: 'src-1',
        sourceTitle: 'Sóng cơ',
        subjectTag: 'Vật lí',
        rawText: 'Sóng cơ là dao động cơ lan truyền trong môi trường vật chất theo bước sóng lambda.',
      }),
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    const manyMsgs = Array.from({ length: 10 }, (_, i) =>
      makeChatMessage(i % 2 === 0 ? 'user' : 'assistant', i === 9 ? 'Hỏi sóng cơ' : `msg-${i}`),
    );

    await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: manyMsgs,
      grounding: { groundingMode: 'open_verify', sources: [src], includeMindosKb: true },
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    const normalBody = capturedBodies[0] as {
      generationConfig: { maxOutputTokens: number };
      contents: unknown[];
      systemInstruction: { parts: { text: string }[] };
    };
    expect(normalBody.generationConfig.maxOutputTokens).toBe(NORMAL_MAX_OUTPUT_TOKENS);
    expect(normalBody.contents).toHaveLength(6);
    expect(normalBody.systemInstruction.parts[0].text).not.toContain('<USER_SOURCES>');

    await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Tóm tắt 20/80')],
      grounding: { groundingMode: 'combined', sources: [src], includeMindosKb: false, studyAction: 'summary_20_80' },
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect((capturedBodies[1] as { generationConfig: { maxOutputTokens: number } }).generationConfig.maxOutputTokens).toBe(
      QUICK_ACTION_MAX_OUTPUT_TOKENS,
    );

    await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Tạo 3 câu Active Recall')],
      grounding: { groundingMode: 'combined', sources: [src], includeMindosKb: false, studyAction: 'active_recall_3' },
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect((capturedBodies[2] as { generationConfig: { maxOutputTokens: number } }).generationConfig.maxOutputTokens).toBe(
      QUICK_ACTION_MAX_OUTPUT_TOKENS,
    );
  });

  it('caches quick-action results by (sourceIds + contentHash) in memory and sessionStorage', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Tóm tắt 20/80 đã cache.' }] } }] }),
    }));

    const baseSrc: StoredCustomSource = {
      id: 'src-cache',
      title: 'Con lắc',
      subjectTag: 'Vật lí',
      kind: 'note',
      rawText: 'Chu kỳ con lắc đơn phụ thuộc chiều dài l và gia tốc trọng trường g.',
      wordCount: 15,
      chunks: chunkDocument({
        sourceId: 'src-cache',
        sourceTitle: 'Con lắc',
        subjectTag: 'Vật lí',
        rawText: 'Chu kỳ con lắc đơn phụ thuộc chiều dài l và gia tốc trọng trường g.',
      }),
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    const call = (sources: StoredCustomSource[]) =>
      sendByokChat({
        cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'dummy-key' },
        state: defaultState(),
        activeTab: 'study',
        activeQuestion: null,
        messages: [makeChatMessage('user', 'Tóm tắt cốt lõi 20/80 từ nguồn')],
        grounding: { groundingMode: 'combined', sources, includeMindosKb: false, studyAction: 'summary_20_80' },
        fetchFn: fetchMock as unknown as typeof fetch,
      });

    const first = await call([baseSrc]);
    expect(first.ok).toBe(true);
    expect(first.cached).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(QUICK_ACTION_CACHE_STORAGE)).toBeTruthy();

    // Repeated click -> 0 tokens, served from cache
    const second = await call([baseSrc]);
    expect(second.cached).toBe(true);
    expect(second.reply).toBe('Tóm tắt 20/80 đã cache.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Changed content -> cache miss, refetches
    const modifiedSrc: StoredCustomSource = {
      ...baseSrc,
      rawText: `${baseSrc.rawText} Biên độ nhỏ để dao động điều hòa.`,
    };
    const third = await call([modifiedSrc]);
    expect(third.cached).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses verified Gemini model priority list and accepts AQ. keys via ?key= query param', async () => {
    expect(GEMINI_MODELS).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
    ]);

    let capturedUrl = '';
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }),
      };
    });

    const res = await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'AQ.Ab8RN6TestKey123' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Chào bạn')],
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(res.ok).toBe(true);
    expect(capturedUrl).toContain('gemini-3.5-flash-lite:generateContent?key=AQ.Ab8RN6TestKey123');
  });

  it('attaches inlineData image payload in sendByokChat and extracts LaTeX via extractTextFromImageByok', async () => {
    const img = { mimeType: 'image/jpeg', base64: 'ZmFrZS1pbWFnZQ==' };

    // Zero-key friendly error for OCR
    const noKeyOcr = await extractTextFromImageByok({ cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: '' }, image: img });
    expect(noKeyOcr.ok).toBe(false);
    expect(noKeyOcr.error).toContain('API Key cá nhân');

    // Zero-key friendly reply when sending image in chat
    const noKeyChat = await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: '' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Xem ảnh giúp mình')],
      image: img,
    });
    expect(noKeyChat.ok).toBe(true);
    expect(noKeyChat.reply).toContain('API Key cá nhân');

    // BYOK image chat attaches inlineData
    let capturedBody: Record<string, unknown> = {};
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Đề: $x^2 - 5x + 6 = 0$' }] } }] }),
      };
    });

    await sendByokChat({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'AQ.VisionKey' },
      state: defaultState(),
      activeTab: 'study',
      activeQuestion: null,
      messages: [makeChatMessage('user', 'Gợi mở bài này')],
      image: img,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    const contents = capturedBody.contents as { parts: Record<string, unknown>[] }[];
    expect(contents[0].parts.some((p) => 'inlineData' in p)).toBe(true);

    // BYOK OCR extracts text cleanly
    const ocrRes = await extractTextFromImageByok({
      cfg: { ...DEFAULT_BYOK_CONFIG, apiKey: 'AQ.VisionKey' },
      image: img,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(ocrRes.ok).toBe(true);
    expect(ocrRes.text).toContain('$x^2 - 5x + 6 = 0$');
  });
});
