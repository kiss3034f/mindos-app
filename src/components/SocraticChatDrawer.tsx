// Collapsible BYOK Socratic Chatbox with NotebookLM-style 3-Mode Source Grounding & Quick Study Pills.
// Privacy-First: default sessionStorage key, optional isolated localStorage key, never exported with profile JSON.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GroundingMode, MindState } from '../state/schema';
import type {
  GeneratedRecallCard,
  SourceStudyAction,
  StoredCustomSource,
} from '../services/sourceRetrieval';
import {
  clearByokKey,
  GEMINI_MODELS,
  getStarterPillsForTab,
  isByokActive,
  loadByokConfig,
  makeChatMessage,
  saveByokConfig,
  sendByokChat,
  testByokConnection,
  type ActiveQuestionContext,
  type ByokConfig,
  type ByokTestResult,
  type ChatContextTab,
  type ChatMessage,
  type GeminiModel,
} from '../services/byokChatService';
import { QUICK_STUDY_PILLS } from '../spaces/CustomSourceStudio';
import {
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconInfo,
  IconKey,
  IconMessageCircle,
  IconSend,
  IconSettings,
  IconTrash,
  IconX,
} from './Icons';

const GROUNDING_MODES: { id: GroundingMode; label: string; short: string; desc: string }[] = [
  {
    id: 'strict_user_only',
    label: 'Chỉ theo tài liệu của tôi',
    short: 'Chỉ theo tài liệu',
    desc: 'Chỉ dùng các đoạn trích từ nguồn bạn đang tick chọn, trích dẫn rõ từng đoạn và báo không tìm thấy nếu ngoài nguồn.',
  },
  {
    id: 'combined',
    label: 'Kết hợp tài liệu & AI ngoài',
    short: 'Kết hợp & AI ngoài',
    desc: 'Ưu tiên nguồn của bạn + thư viện MindOS trước, sau đó bổ sung kiến thức AI ngoài (gắn nhãn màu hổ phách).',
  },
  {
    id: 'open_verify',
    label: 'AI ngoài tự do',
    short: 'AI ngoài tự do',
    desc: 'Trò chuyện trực tiếp bằng AI ngoài (BYOK) ngay cả khi chưa tải nguồn nào — vẫn giữ gợi mở Socratic & nhắc đối chiếu SGK.',
  },
];

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={idx} className="px-1 py-0.5 rounded bg-card border border-rule text-[12px] font-mono text-brand">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={idx} className="font-bold text-heading">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listBuf: string[] = [];
  let tableBuf: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listBuf.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-4 space-y-1 my-1">
        {listBuf.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    listBuf = [];
  };

  const flushTable = (keyPrefix: string) => {
    if (tableBuf.length < 2) {
      tableBuf.forEach((l, i) => blocks.push(<p key={`${keyPrefix}-tp${i}`}>{renderInline(l)}</p>));
      tableBuf = [];
      return;
    }
    const parseRow = (r: string) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const header = parseRow(tableBuf[0]);
    const bodyRows = tableBuf.slice(1).filter((r) => !/^\|?\s*[-:]+\s*\|/.test(r)).map(parseRow);
    blocks.push(
      <div key={`${keyPrefix}-tbl`} className="overflow-x-auto my-1.5 rounded-lg border border-rule">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-card text-left text-heading">
              {header.map((h, i) => <th key={i} className="p-1.5 border-b border-rule font-bold">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {bodyRows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => <td key={ci} className="p-1.5 align-top">{renderInline(cell)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
    tableBuf = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(`l${idx}`);
      flushTable(`t${idx}`);
      return;
    }
    if (line.startsWith('|') && line.endsWith('|')) {
      flushList(`l${idx}`);
      tableBuf.push(line);
      return;
    }
    flushTable(`t${idx}`);
    const bulletMatch = line.match(/^[-•*]\s+(.*)$/);
    const numMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (bulletMatch || numMatch) {
      listBuf.push((bulletMatch?.[1] ?? numMatch?.[1]) || '');
    } else {
      flushList(`l${idx}`);
      blocks.push(<p key={`p-${idx}`} className="leading-relaxed">{renderInline(line)}</p>);
    }
  });
  flushList('end');
  flushTable('end');

  return <div className="space-y-1.5 text-sm">{blocks}</div>;
}

export function SocraticChatDrawer({
  state,
  activeTab,
  activeQuestion,
  sources = [],
  groundingMode = 'combined',
  includeMindosKb = true,
  externalActionRequest,
  onChangeGroundingMode,
  onToggleSource,
  onToggleMindosKb,
  onOpenSourceStudio,
  onSaveRecallCards,
}: {
  state: MindState;
  activeTab: ChatContextTab;
  activeQuestion: ActiveQuestionContext | null;
  sources?: StoredCustomSource[];
  groundingMode?: GroundingMode;
  includeMindosKb?: boolean;
  externalActionRequest?: { action: SourceStudyAction; nonce: number } | null;
  onChangeGroundingMode?: (mode: GroundingMode) => void;
  onToggleSource?: (id: string, enabled: boolean) => void;
  onToggleMindosKb?: (enabled: boolean) => void;
  onOpenSourceStudio?: () => void;
  onSaveRecallCards?: (cards: GeneratedRecallCard[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sourcesPanelOpen, setSourcesPanelOpen] = useState(false);
  const [savedCardMsgIds, setSavedCardMsgIds] = useState<Record<string, boolean>>({});
  const [expandedCiteKey, setExpandedCiteKey] = useState<string | null>(null);

  const [cfg, setCfg] = useState<ByokConfig>(() => loadByokConfig());
  const [draftCfg, setDraftCfg] = useState<ByokConfig>(() => loadByokConfig());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ByokTestResult | null>(null);
  const [saveNote, setSaveNote] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const testAbortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  const byokConnected = useMemo(() => isByokActive(cfg), [cfg]);
  const starterPills = useMemo(() => getStarterPillsForTab(activeTab), [activeTab]);
  const enabledSources = useMemo(() => sources.filter((s) => s.enabled), [sources]);

  // Ensure any in-flight network request is aborted cleanly on unmount
  useEffect(() => {
    return () => {
      testAbortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleOpenSettings = () => {
    setDraftCfg(cfg);
    setTestResult(null);
    setSaveNote('');
    setSettingsOpen((v) => !v);
  };

  const handleSaveKey = () => {
    // 100% local, synchronous, ZERO network calls (< 50ms)
    const trimmedKey = draftCfg.apiKey.trim();
    const nextCfg: ByokConfig = { ...draftCfg, apiKey: trimmedKey };
    saveByokConfig(nextCfg);
    setDraftCfg(nextCfg);
    setCfg(nextCfg);
    setSaveNote(
      trimmedKey
        ? nextCfg.rememberOnDevice
          ? 'Đã lưu Key trên thiết bị cá nhân (localStorage tách biệt khỏi hồ sơ).'
          : 'Đã lưu tạm Key cho phiên này (tự xóa khi đóng tab).'
        : 'Đã chuyển về Chế độ Trợ lý Cục bộ (không dùng Key).',
    );
    setErrorMsg('');
  };

  const handleClearKey = () => {
    testAbortRef.current?.abort();
    chatAbortRef.current?.abort();
    clearByokKey();
    const cleared: ByokConfig = { ...draftCfg, apiKey: '', rememberOnDevice: false };
    setDraftCfg(cleared);
    setCfg((prev) => ({ ...prev, apiKey: '', rememberOnDevice: false }));
    setTesting(false);
    setTestResult(null);
    setSaveNote('Đã xóa sạch API Key khỏi sessionStorage & localStorage.');
  };

  const handleCancelTestKey = () => {
    testAbortRef.current?.abort();
  };

  const handleTestKey = async () => {
    testAbortRef.current?.abort();
    const controller = new AbortController();
    testAbortRef.current = controller;
    setTesting(true);
    setTestResult(null);
    setSaveNote('');
    try {
      const res = await testByokConnection(draftCfg, fetch, { signal: controller.signal });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        message: `Không thể kiểm tra kết nối: ${err instanceof Error ? err.message : 'Lỗi không xác định'}.`,
      });
    } finally {
      if (testAbortRef.current === controller) {
        testAbortRef.current = null;
      }
      setTesting(false);
    }
  };

  const handleCancelChat = () => {
    chatAbortRef.current?.abort();
  };

  const handleSend = async (rawText?: string, studyAction?: SourceStudyAction) => {
    const pillLabel = studyAction ? QUICK_STUDY_PILLS.find((p) => p.id === studyAction)?.label : undefined;
    const text = (rawText ?? pillLabel ?? input).trim();
    if (!text || loading) return;
    setErrorMsg('');
    setStatusMsg('');

    const userMsg = makeChatMessage('user', text);
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      const res = await sendByokChat({
        cfg,
        state,
        activeTab,
        activeQuestion,
        messages: nextHistory,
        grounding: {
          groundingMode,
          sources,
          includeMindosKb,
          studyAction,
        },
        signal: controller.signal,
        onStatus: (msg) => setStatusMsg(msg),
      });

      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          makeChatMessage('assistant', res.reply, {
            mode: res.mode,
            modelUsed: res.modelUsed,
            generatedRecallCards: res.generatedRecallCards,
            groundingMode,
            sourceCitations: res.sourceCitations,
            webSources: res.webSources,
            hasExternalAiSupplement: res.hasExternalAiSupplement,
            webSearchFallbackNotice: res.webSearchFallbackNotice,
          }),
        ]);
      } else {
        setErrorMsg(res.error || 'Có lỗi xảy ra khi gọi API.');
      }
    } catch (err) {
      setErrorMsg(`Lỗi không mong muốn: ${err instanceof Error ? err.message : 'Không rõ'}.`);
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      setLoading(false);
      setStatusMsg('');
    }
  };

  // Trigger quick study action when clicked from CustomSourceStudio
  const lastHandledNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!externalActionRequest || externalActionRequest.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = externalActionRequest.nonce;
    setOpen(true);
    const label = QUICK_STUDY_PILLS.find((p) => p.id === externalActionRequest.action)?.label ?? '';
    void handleSend(label, externalActionRequest.action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalActionRequest?.nonce]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const activeModeMeta = GROUNDING_MODES.find((m) => m.id === groundingMode) ?? GROUNDING_MODES[1];

  return (
    <>
      {/* Floating Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý Socratic"
          className="fixed bottom-[72px] lg:bottom-6 right-4 lg:right-6 z-40 no-print inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-card text-heading border border-rule-strong shadow-card-hover hover:border-brand hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-brand-soft text-brand">
            <IconMessageCircle className="w-4 h-4" />
            <span
              className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-card ${
                byokConnected ? 'bg-ok' : 'bg-muted'
              }`}
              title={byokConnected ? 'BYOK đã kết nối' : 'Chế độ cục bộ'}
            />
          </span>
          <span className="text-xs font-bold whitespace-nowrap">Trợ lý Socratic</span>
          {enabledSources.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold tabular-nums">
              {enabledSources.length} nguồn
            </span>
          )}
        </button>
      )}

      {/* Slide-over Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]" onClick={() => setOpen(false)} aria-hidden="true" />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Trợ lý Socratic"
            className="relative z-10 w-full sm:w-[460px] h-full bg-card border-l border-rule shadow-2xl flex flex-col"
          >
            {/* Header */}
            <header className="px-4 py-3 border-b border-rule flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <IconMessageCircle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-heading leading-tight truncate">Trợ lý Socratic</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        byokConnected ? 'bg-ok-soft text-ok' : 'bg-subtle text-muted border border-rule'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${byokConnected ? 'bg-ok' : 'bg-muted'}`} />
                      {byokConnected
                        ? cfg.provider === 'gemini' ? `BYOK · ${cfg.geminiModel}` : 'BYOK · Tùy chỉnh'
                        : 'Chế độ cục bộ'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  aria-label="Cài đặt API Key"
                  title="Cài đặt API Key (BYOK)"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                    settingsOpen ? 'bg-brand-soft text-brand border-brand' : 'bg-subtle text-body border-rule hover:text-heading'
                  }`}
                >
                  <IconSettings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => { setMessages([]); setErrorMsg(''); }}
                  aria-label="Xóa hội thoại"
                  title="Xóa lịch sử hội thoại"
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-subtle border border-rule text-body hover:text-bad cursor-pointer"
                >
                  <IconTrash className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng Trợ lý Socratic"
                  title="Đóng"
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-subtle border border-rule text-body hover:text-heading cursor-pointer"
                >
                  <IconX className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* 3-MODE GROUNDING CONTROL TOOLBAR */}
            <div className="px-3 py-2 bg-subtle border-b border-rule space-y-2 shrink-0 text-[11px]">
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-card border border-rule" role="group" aria-label="Chế độ bám nguồn">
                {GROUNDING_MODES.map((m) => {
                  const active = groundingMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      title={m.desc}
                      onClick={() => onChangeGroundingMode?.(m.id)}
                      className={`px-1.5 py-1.5 rounded-md font-semibold transition-all cursor-pointer leading-tight ${
                        active ? 'bg-brand text-white shadow-sm' : 'text-body hover:text-heading'
                      }`}
                    >
                      {m.short}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={sourcesPanelOpen}
                  onClick={() => setSourcesPanelOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 font-semibold text-heading hover:text-brand cursor-pointer"
                >
                  <IconFolder className="w-3.5 h-3.5 text-brand" />
                  <span>Nguồn đang bật ({enabledSources.length}/{sources.length})</span>
                  <IconChevronDown className={`w-3.5 h-3.5 transition-transform ${sourcesPanelOpen ? 'rotate-180' : ''}`} />
                </button>
                {onOpenSourceStudio && (
                  <button
                    type="button"
                    onClick={() => { setOpen(false); onOpenSourceStudio(); }}
                    className="text-brand font-semibold hover:underline cursor-pointer"
                  >
                    + Quản lý Kho Nguồn
                  </button>
                )}
              </div>

              {sourcesPanelOpen && (
                <div className="rounded-lg bg-card border border-rule p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                  {groundingMode !== 'strict_user_only' && (
                    <label className="flex items-center gap-2 cursor-pointer text-heading font-semibold pb-1 border-b border-rule">
                      <input
                        type="checkbox"
                        checked={includeMindosKb}
                        onChange={(e) => onToggleMindosKb?.(e.target.checked)}
                        className="accent-indigo-600"
                      />
                      <span className="truncate">Kho kiến thức gốc MindOS</span>
                    </label>
                  )}
                  {sources.length === 0 ? (
                    <p className="text-muted text-[11px]">Chưa có nguồn cá nhân nào. Bấm "+ Quản lý Kho Nguồn" để thêm.</p>
                  ) : (
                    sources.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 cursor-pointer text-heading">
                        <input
                          type="checkbox"
                          checked={s.enabled}
                          onChange={(e) => onToggleSource?.(s.id, e.target.checked)}
                          className="accent-indigo-600 shrink-0"
                        />
                        <span className="truncate flex-1">{s.title}</span>
                        <span className="text-[10px] text-muted shrink-0">{s.chunks.length}đ</span>
                      </label>
                    ))
                  )}
                </div>
              )}

              <p className="text-[10px] text-muted flex items-start gap-1">
                <IconInfo className="w-3 h-3 text-brand shrink-0 mt-0.5" />
                <span><strong>{activeModeMeta.label}:</strong> {activeModeMeta.desc}</span>
              </p>
            </div>

            {/* Inline BYOK Key Setup Panel */}
            {settingsOpen && (
              <div className="p-4 border-b border-rule bg-subtle space-y-3 text-xs overflow-y-auto max-h-[52vh] shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-heading">
                    <IconKey className="w-4 h-4 text-brand" />
                    Kết nối API Key cá nhân (BYOK)
                  </div>
                  <button type="button" onClick={() => setSettingsOpen(false)} className="underline text-muted hover:text-heading cursor-pointer">
                    Thu gọn
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-card border border-rule">
                  <button
                    type="button"
                    onClick={() => setDraftCfg((p) => ({ ...p, provider: 'gemini' }))}
                    className={`py-1.5 rounded-lg font-semibold cursor-pointer ${draftCfg.provider === 'gemini' ? 'bg-brand-soft text-brand' : 'text-muted'}`}
                  >
                    Google Gemini
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftCfg((p) => ({ ...p, provider: 'custom' }))}
                    className={`py-1.5 rounded-lg font-semibold cursor-pointer ${draftCfg.provider === 'custom' ? 'bg-brand-soft text-brand' : 'text-muted'}`}
                  >
                    Endpoint tùy chỉnh
                  </button>
                </div>

                {draftCfg.provider === 'gemini' ? (
                  <select
                    id="byok-model"
                    value={draftCfg.geminiModel}
                    onChange={(e) => setDraftCfg((p) => ({ ...p, geminiModel: e.target.value as GeminiModel }))}
                    className="input text-xs min-h-[36px] bg-card"
                  >
                    {GEMINI_MODELS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                ) : (
                  <div className="space-y-2">
                    <input value={draftCfg.customBaseUrl} onChange={(e) => setDraftCfg((p) => ({ ...p, customBaseUrl: e.target.value }))} placeholder="http://localhost:11434/v1/chat/completions" className="input text-xs min-h-[36px] bg-card" />
                    <input value={draftCfg.customModel} onChange={(e) => setDraftCfg((p) => ({ ...p, customModel: e.target.value }))} placeholder="qwen2.5:7b" className="input text-xs min-h-[36px] bg-card" />
                  </div>
                )}

                <div className="flex gap-1.5">
                  <input
                    id="byok-key"
                    type={showKey ? 'text' : 'password'}
                    value={draftCfg.apiKey}
                    onChange={(e) => setDraftCfg((p) => ({ ...p, apiKey: e.target.value }))}
                    placeholder="Dán API Key cá nhân..."
                    autoComplete="off"
                    className="input text-xs min-h-[36px] bg-card flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                    className="w-9 h-9 rounded-xl bg-card border border-rule text-body flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {showKey ? <IconEyeOff className="w-4 h-4" /> : <IconEye className="w-4 h-4" />}
                  </button>
                </div>

                <label className="flex items-start gap-2 cursor-pointer text-[11px] text-heading">
                  <input
                    type="checkbox"
                    checked={Boolean(draftCfg.enableWebSearch)}
                    onChange={(e) => setDraftCfg((p) => ({ ...p, enableWebSearch: e.target.checked }))}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <span>Cho phép AI tra cứu thêm trên web (nếu key của bạn hỗ trợ).</span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer text-[11px] text-heading">
                  <input
                    type="checkbox"
                    checked={draftCfg.rememberOnDevice}
                    onChange={(e) => setDraftCfg((p) => ({ ...p, rememberOnDevice: e.target.checked }))}
                    className="mt-0.5"
                  />
                  <span>Ghi nhớ API Key trên thiết bị cá nhân này (không bao giờ xuất ra JSON hồ sơ).</span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleSaveKey} className="btn-primary text-xs min-h-[34px] px-3 py-1">Lưu Key</button>
                  {!testing ? (
                    <button type="button" onClick={() => void handleTestKey()} className="btn-secondary text-xs min-h-[34px] px-3 py-1">
                      Kiểm tra kết nối
                    </button>
                  ) : (
                    <button type="button" onClick={handleCancelTestKey} className="btn-secondary text-xs min-h-[34px] px-3 py-1 border-warn text-warn">
                      Hủy kiểm tra
                    </button>
                  )}
                  <button type="button" onClick={handleClearKey} className="btn-danger text-xs min-h-[34px] px-3 py-1">Xóa Key ngay</button>
                </div>

                {testResult && (
                  <div className={`rounded-xl border px-3 py-2 flex items-start gap-1.5 text-[11px] font-semibold ${testResult.ok ? 'bg-ok-soft border-ok text-ok' : 'bg-bad-soft border-bad text-bad'}`}>
                    {testResult.ok && <IconCheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{testResult.message}</span>
                  </div>
                )}
                {saveNote && <p className="text-[11px] font-semibold text-ok">{saveNote}</p>}
              </div>
            )}

            {/* Chat Messages Stream */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {groundingMode === 'strict_user_only' && enabledSources.length === 0 && (
                <div className="callout-warn text-xs space-y-2">
                  <div className="font-bold">Chế độ "Chỉ theo tài liệu của tôi" chưa có nguồn nào được bật</div>
                  <p>Hãy tick chọn hoặc thêm ít nhất 1 nguồn tài liệu cá nhân để hỏi đáp có trích dẫn chính xác.</p>
                  {onOpenSourceStudio && (
                    <button
                      type="button"
                      onClick={() => { setOpen(false); onOpenSourceStudio(); }}
                      className="btn-secondary text-xs min-h-[32px] px-3 py-1"
                    >
                      Mở Kho Nguồn cá nhân
                    </button>
                  )}
                </div>
              )}

              {groundingMode === 'open_verify' && (
                <div className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-[11px] text-warn font-medium">
                  Chế độ <strong>AI ngoài tự do</strong>: không cần tải nguồn vẫn trò chuyện được bằng BYOK — hãy luôn đối chiếu SGK và tự suy luận trước khi xem kết quả.
                </div>
              )}

              {activeTab === 'practice' && activeQuestion && (
                <div className="rounded-xl bg-violet-ui-soft border border-rule px-3 py-2 text-[11px] text-heading">
                  <strong className="text-violet-ui">Ngữ cảnh an toàn:</strong> {activeQuestion.id} · {activeQuestion.topic} (Bước {activeQuestion.step}/4 — khóa đáp án)
                </div>
              )}

              {messages.length === 0 ? (
                <div className="py-4 space-y-4">
                  <div className="text-center space-y-1 px-2">
                    <div className="text-base font-bold text-heading">Hỏi đáp bám nguồn & phản biện Socratic</div>
                    <p className="text-xs text-muted">
                      {enabledSources.length > 0
                        ? `Đang kết nối ${enabledSources.length} nguồn cá nhân qua BM25 cục bộ.`
                        : 'Chế độ cục bộ — không cần API Key vẫn trích dẫn nguồn hoặc gợi mở 4 bước.'}
                    </p>
                  </div>

                  {enabledSources.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-muted uppercase tracking-wide">Hành động nhanh từ nguồn</div>
                      {QUICK_STUDY_PILLS.map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => void handleSend(pill.label, pill.id)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl border border-brand/30 bg-brand-soft hover:bg-brand hover:text-white text-xs font-semibold text-heading transition-colors cursor-pointer"
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {starterPills.map((pill) => (
                        <button
                          key={pill}
                          type="button"
                          onClick={() => void handleSend(pill)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl border border-rule bg-subtle hover:border-brand hover:bg-brand-soft text-xs font-semibold text-heading transition-colors cursor-pointer"
                        >
                          {pill}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                        m.role === 'user'
                          ? 'bg-brand text-white text-sm rounded-br-md'
                          : 'bg-subtle border border-rule text-heading rounded-bl-md'
                      }`}
                    >
                      {m.role === 'user' ? (
                        <p className="whitespace-pre-line text-sm leading-relaxed">{m.content}</p>
                      ) : (
                        <>
                          {/* Origin Separation Badges: Indigo (verified source) vs Amber (external AI supplement) */}
                          {(m.hasExternalAiSupplement || (m.sourceCitations && m.sourceCitations.length > 0)) && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {m.sourceCitations && m.sourceCitations.length > 0 && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-brand-soft text-brand border border-brand/30 text-[10px] font-bold">
                                  Nguồn xác thực
                                </span>
                              )}
                              {m.hasExternalAiSupplement && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warn-soft text-warn border border-warn/40 text-[10px] font-bold">
                                  AI bổ sung — nên đối chiếu SGK
                                </span>
                              )}
                            </div>
                          )}

                          {m.webSearchFallbackNotice && (
                            <div className="mb-2 rounded-lg bg-warn-soft border border-warn/40 px-2.5 py-1.5 text-[11px] text-warn font-medium">
                              {m.webSearchFallbackNotice}
                            </div>
                          )}

                          <SimpleMarkdown content={m.content} />

                          {/* Clickable Indigo source citation pills */}
                          {m.sourceCitations && m.sourceCitations.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-rule space-y-1.5">
                              <div className="flex flex-wrap gap-1.5">
                                {m.sourceCitations.map((c) => {
                                  const ck = `${m.id}_${c.sourceId}_${c.chunkIndex}`;
                                  const isExp = expandedCiteKey === ck;
                                  return (
                                    <button
                                      key={ck}
                                      type="button"
                                      onClick={() => setExpandedCiteKey(isExp ? null : ck)}
                                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-brand-soft text-brand border border-brand/30 hover:bg-brand hover:text-white text-[10px] font-semibold transition-colors cursor-pointer"
                                    >
                                      {c.label}
                                    </button>
                                  );
                                })}
                              </div>
                              {m.sourceCitations.map((c) => {
                                const ck = `${m.id}_${c.sourceId}_${c.chunkIndex}`;
                                if (expandedCiteKey !== ck) return null;
                                return (
                                  <div key={`${ck}-ex`} className="rounded-lg bg-card border border-brand/30 p-2 text-[11px] text-heading leading-relaxed">
                                    <strong className="text-brand">{c.label}:</strong> "{c.excerpt}"
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Clickable Web grounding source pills */}
                          {m.webSources && m.webSources.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-rule flex flex-wrap gap-1.5">
                              {m.webSources.map((w) => (
                                <a
                                  key={w.uri}
                                  href={w.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-warn-soft text-warn border border-warn/40 hover:underline text-[10px] font-semibold"
                                >
                                  Nguồn web: {w.title}
                                </a>
                              ))}
                            </div>
                          )}

                          {m.generatedRecallCards && m.generatedRecallCards.length > 0 && onSaveRecallCards && (
                            <div className="mt-2.5 pt-2 border-t border-rule">
                              {savedCardMsgIds[m.id] ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
                                  <IconCheck className="w-3.5 h-3.5" />
                                  Đã lưu {m.generatedRecallCards.length} thẻ vào hàng đợi Ebbinghaus!
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSaveRecallCards(m.generatedRecallCards ?? []);
                                    setSavedCardMsgIds((p) => ({ ...p, [m.id]: true }));
                                  }}
                                  className="btn-primary text-xs min-h-[32px] px-3 py-1"
                                >
                                  Lưu {m.generatedRecallCards.length} thẻ vào Ebbinghaus
                                </button>
                              )}
                            </div>
                          )}
                          <div className="mt-1.5 text-[10px] text-muted">
                            {m.mode === 'offline' ? 'Trợ lý Cục bộ' : m.mode === 'gemini' ? `Gemini (${m.modelUsed || cfg.geminiModel})` : 'Endpoint tùy chỉnh'}
                            {m.groundingMode === 'strict_user_only' && ' · Chỉ theo tài liệu'}
                            {m.groundingMode === 'open_verify' && ' · AI ngoài tự do'}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md bg-subtle border border-rule px-3.5 py-2.5 text-xs text-muted space-y-1.5">
                    <div>Đang truy xuất đoạn nguồn & suy nghĩ câu hỏi gợi mở...</div>
                    {statusMsg && <div className="text-[11px] text-warn">{statusMsg}</div>}
                    <button type="button" onClick={handleCancelChat} className="text-[11px] font-semibold text-bad underline cursor-pointer">
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div role="alert" className="callout-bad text-xs flex items-start justify-between gap-2">
                  <span>{errorMsg}</span>
                  <button type="button" onClick={() => setErrorMsg('')} className="underline text-muted shrink-0 cursor-pointer">Đóng</button>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Footer Pills & Input Composer */}
            <div className="border-t border-rule p-3 bg-card space-y-2 shrink-0">
              {enabledSources.length > 0 && messages.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {QUICK_STUDY_PILLS.map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSend(pill.label, pill.id)}
                      className="px-2.5 py-1 rounded-full border border-brand/30 bg-brand-soft text-[11px] font-semibold text-brand whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); void handleSend(); }} className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onInputKeyDown}
                  placeholder={groundingMode === 'strict_user_only' ? 'Hỏi điều gì có trong nguồn đã tick...' : 'Gõ suy luận thử hoặc câu hỏi của bạn...'}
                  className="input text-xs min-h-[40px] max-h-24 resize-none flex-1"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label="Gửi tin nhắn"
                  className="btn-primary min-h-[40px] w-10 px-0 shrink-0"
                >
                  <IconSend className="w-4 h-4" />
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
