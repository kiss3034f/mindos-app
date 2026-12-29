import { describe, it, expect, beforeEach, vi } from 'vitest';
import { defaultState } from '../state/schema';
import {
  answerOfflineSocratic,
  buildSocraticSystemPrompt,
  clearByokKey,
  DEFAULT_BYOK_CONFIG,
  isByokActive,
  loadByokConfig,
  LOCAL_KEY_STORAGE,
  makeChatMessage,
  saveByokConfig,
  sendByokChat,
  SESSION_KEY_STORAGE,
  sliceMessagesWindow,
  testByokConnection,
  type ActiveQuestionContext,
} from './byokChatService';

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
    expect(res.modelUsed).toBe('gemini-3.5-flash');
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
});
