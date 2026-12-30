// Tab 4 — Xưởng Ghi nhớ & Nén dữ liệu (Segmented Sub-Tab Bar + Pure-White 2-Column Narrow Notes).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MindState } from '../state/schema';
import { createCard, dueCards, formatDueLocal, nextCheckpointLabel, reviewCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { todayISO, uid } from '../engine/time';
import { Accordion, Pagination, SegmentedTabs } from '../components/Common';
import { MathText } from '../components/MathText';
import type { MasteryLevel } from '../engine/progression';
import { IconCheck, IconChevronDown, IconPause, IconPlay, IconReset, IconSparkles } from '../components/Icons';

export type MemTool = 'srs' | 'recall' | 'notes' | 'mnemonic' | 'kaizen' | 'kumon';

const KAIZEN_RADIUS = 84;
const KAIZEN_CIRCUMFERENCE = 2 * Math.PI * KAIZEN_RADIUS;

export function Tab4Memory({
  state,
  onUpdateState,
  initialTool,
  launchNonce = 0,
  effectiveLevel = 1,
  previewAllLevels = false,
  prefillRecall,
  onOpenSources,
  onEnablePreviewAll,
  embedded = false,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  initialTool?: MemTool;
  launchNonce?: number;
  effectiveLevel?: MasteryLevel;
  previewAllLevels?: boolean;
  prefillRecall?: { text: string; nonce: number } | null;
  onOpenSources?: () => void;
  onEnablePreviewAll?: () => void;
  embedded?: boolean;
}) {
  const [tool, setTool] = useState<MemTool>(initialTool ?? 'srs');
  const [advOpen, setAdvOpen] = useState<boolean>(
    effectiveLevel >= 3 || initialTool === 'notes' || initialTool === 'mnemonic',
  );
  const today = todayISO();

  // SRS state
  const due = useMemo(() => dueCards(state.data_collections.spaced_repetition_queue), [state.data_collections.spaced_repetition_queue]);
  const [srsFilter, setSrsFilter] = useState<'all' | 'due' | 'mastered'>('all');
  const [srsPage, setSrsPage] = useState(1);
  const [notesPage, setNotesPage] = useState(1);
  const [mnPage, setMnPage] = useState(1);
  const [revealBack, setRevealBack] = useState(false);
  const [practiceAheadIdx, setPracticeAheadIdx] = useState<number | null>(null);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [srsMsg, setSrsMsg] = useState('');

  // Active Recall Blank Sheet state
  const [refText, setRefText] = useState('');
  const [hiddenRef, setHiddenRef] = useState(false);
  const [recalledText, setRecalledText] = useState('');
  const [compared, setCompared] = useState(false);
  const [recallMsg, setRecallMsg] = useState('');

  // Dual-Column Narrow Notes
  const [noteTitle, setNoteTitle] = useState('');
  const [noteLeft, setNoteLeft] = useState('');
  const [noteRight, setNoteRight] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Bizarre Mnemonics 3-Step Builder
  const [mnConcept, setMnConcept] = useState('');
  const [mnMeaning, setMnMeaning] = useState('');
  const [mnImage, setMnImage] = useState('');
  const [mnScene, setMnScene] = useState('');
  const [mnMsg, setMnMsg] = useState('');

  // Kaizen 6-minute Rescue Timer (drift-free end timestamp)
  const [kaizenRunning, setKaizenRunning] = useState(false);
  const [kaizenSec, setKaizenSec] = useState(360);
  const kaizenEndRef = useRef<number | null>(null);

  // Kumon Micro-Step
  const [kumonTitle, setKumonTitle] = useState('');
  const [kumonStepsRaw, setKumonStepsRaw] = useState('');

  useEffect(() => {
    if (launchNonce === 0) return;
    if (initialTool) {
      setTool(initialTool);
      if (initialTool === 'notes' || initialTool === 'mnemonic') {
        setAdvOpen(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchNonce]);

  useEffect(() => {
    if (effectiveLevel >= 3) setAdvOpen(true);
  }, [effectiveLevel]);

  useEffect(() => {
    if (!prefillRecall) return;
    setTool('recall');
    setRefText(prefillRecall.text);
    setHiddenRef(false);
    setCompared(false);
    setRecalledText('');
    setRecallMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillRecall?.nonce]);

  useEffect(() => {
    if (!kaizenRunning) {
      kaizenEndRef.current = null;
      return;
    }
    if (kaizenEndRef.current === null) {
      kaizenEndRef.current = Date.now() + kaizenSec * 1000;
    }
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil(((kaizenEndRef.current ?? Date.now()) - Date.now()) / 1000));
      if (remaining <= 0) {
        kaizenEndRef.current = null;
        setKaizenRunning(false);
        setKaizenSec(0);
        onUpdateState((st) => ({
          ...st,
          data_collections: {
            ...st.data_collections,
            focus_sessions: [
              { id: uid('kz'), mode: 'kaizen6' as const, task: 'Kaizen 6 phút cứu nguy', minutes: 6, started_at: new Date().toISOString(), completed: true },
              ...st.data_collections.focus_sessions,
            ].slice(0, 100),
            seinfeld_streak_dates: st.data_collections.seinfeld_streak_dates.includes(today)
              ? st.data_collections.seinfeld_streak_dates
              : [...st.data_collections.seinfeld_streak_dates, today],
          },
        }));
      } else {
        setKaizenSec(remaining);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [kaizenRunning, today, onUpdateState]);

  const kaizenStage = kaizenSec > 240 ? '1/3 · Active Recall (2 phút)' : kaizenSec > 120 ? '2/3 · Spaced Repetition (2 phút)' : '3/3 · Luyện tập chủ đích (2 phút)';
  const kaizenDashOffset = KAIZEN_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, kaizenSec / 360)));

  const addSrsCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const card = createCard({ front: newFront.trim(), back: newBack.trim(), source: 'manual' });
    const isDup = state.data_collections.spaced_repetition_queue.some((c) => c.key === card.key);
    onUpdateState((st) => {
      const up = upsertByKey(st.data_collections.spaced_repetition_queue, card);
      return { ...st, data_collections: { ...st.data_collections, spaced_repetition_queue: up.list } };
    });
    setSrsMsg(isDup ? 'Thẻ này đã tồn tại (đã chặn trùng lặp).' : 'Đã thêm thẻ mới — lịch ôn mốc 1 sau 24 giờ.');
    setNewFront('');
    setNewBack('');
  };

  const gradeCurrentCard = (recalled: boolean) => {
    const cur = due[0];
    if (!cur) return;
    const updated = reviewCard(cur, recalled);
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        spaced_repetition_queue: st.data_collections.spaced_repetition_queue.map((c) => (c.id === cur.id ? updated : c)),
      },
    }));
    setRevealBack(false);
  };

  const recallOverlap = useMemo(() => {
    if (!compared || !refText.trim()) return null;
    const cleanTok = (s: string) => s.normalize('NFC').toLowerCase().replace(/^[.,;:!?()[\]"'«»]+|[.,;:!?()[\]"'«»]+$/gu, '');
    const recSet = new Set(recalledText.split(/\s+/).map(cleanTok).filter(Boolean));
    const rawTokens = refText.split(/(\s+)/);
    const seen = new Set<string>();
    const missing: string[] = [];
    let totalKey = 0;
    let hitKey = 0;
    const diffTokens = rawTokens.map((tok) => {
      if (/^\s+$/.test(tok)) return { tok, isWord: false, matched: true };
      const key = cleanTok(tok);
      const isKey = key.length >= 2;
      const matched = !isKey || recSet.has(key);
      if (isKey && !seen.has(key)) {
        seen.add(key);
        totalKey++;
        if (matched) hitKey++;
        else missing.push(key);
      }
      return { tok, isWord: isKey, matched };
    });
    const hitPct = totalKey ? Math.round((hitKey / totalKey) * 100) : 0;
    return { hitPct, missing: missing.slice(0, 24), diffTokens };
  }, [compared, refText, recalledText]);

  const saveRecallGapToSrs = () => {
    if (!refText.trim()) return;
    const card = createCard({
      front: `Active Recall: ${refText.slice(0, 80)}...`,
      back: refText.trim(),
      source: 'recall',
    });
    const isDup = state.data_collections.spaced_repetition_queue.some((c) => c.key === card.key);
    onUpdateState((st) => ({
      ...st,
      data_collections: { ...st.data_collections, spaced_repetition_queue: upsertByKey(st.data_collections.spaced_repetition_queue, card).list },
    }));
    setRecallMsg(isDup ? 'Thẻ Active Recall này đã có trong hàng đợi.' : 'Đã lưu vào hàng đợi Ebbinghaus (mốc đầu sau 24 giờ).');
  };

  const saveTwoColNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || (!noteLeft.trim() && !noteRight.trim())) return;
    const now = new Date().toISOString();
    if (editingNoteId) {
      onUpdateState((st) => ({
        ...st,
        data_collections: {
          ...st.data_collections,
          two_column_notes: st.data_collections.two_column_notes.map((n) =>
            n.id === editingNoteId ? { ...n, title: noteTitle.trim(), left: noteLeft.trim(), right: noteRight.trim(), updated_at: now } : n,
          ),
        },
      }));
      setEditingNoteId(null);
    } else {
      onUpdateState((st) => ({
        ...st,
        data_collections: {
          ...st.data_collections,
          two_column_notes: [{ id: uid('nt'), title: noteTitle.trim(), left: noteLeft.trim(), right: noteRight.trim(), created_at: now, updated_at: now }, ...st.data_collections.two_column_notes],
        },
      }));
    }
    setNoteTitle('');
    setNoteLeft('');
    setNoteRight('');
  };

  const saveMnemonic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mnConcept.trim() || !mnScene.trim()) return;
    const key = normalizeKey(mnConcept);
    const isDup = state.data_collections.mnemonics_cards.some((m) => m.key === key);
    onUpdateState((st) => {
      const up = upsertByKey(st.data_collections.mnemonics_cards, {
        id: uid('mn'),
        key,
        concept: mnConcept.trim(),
        meaning: mnMeaning.trim(),
        image: mnImage.trim(),
        bizarre_scene: mnScene.trim(),
        created_at: new Date().toISOString(),
      });
      const srsCard = createCard({
        front: `[Hình ảnh kỳ dị] ${mnConcept.trim()}`,
        back: `${mnMeaning.trim()} · Cảnh nhớ: ${mnScene.trim()}`,
        source: 'mnemonic',
      });
      return {
        ...st,
        data_collections: {
          ...st.data_collections,
          mnemonics_cards: up.list,
          spaced_repetition_queue: upsertByKey(st.data_collections.spaced_repetition_queue, srsCard).list,
        },
      };
    });
    setMnMsg(isDup ? 'Khái niệm này đã có thẻ liên kết (đã chặn trùng lặp).' : 'Đã lưu thẻ hình ảnh kỳ dị & đồng bộ vào lịch ôn Ebbinghaus.');
    setMnConcept('');
    setMnMeaning('');
    setMnImage('');
    setMnScene('');
  };

  const addKumonGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = kumonStepsRaw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!kumonTitle.trim() || lines.length === 0) return;
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        kumon_goals: [
          { id: uid('km'), title: kumonTitle.trim(), steps: lines.map((text) => ({ id: uid('ks'), text, done: false })), created_at: new Date().toISOString() },
          ...st.data_collections.kumon_goals,
        ],
      },
    }));
    setKumonTitle('');
    setKumonStepsRaw('');
  };

  const filteredSrs = useMemo(() => {
    if (srsFilter === 'due') return due;
    if (srsFilter === 'mastered') {
      return state.data_collections.spaced_repetition_queue.filter((c) => c.status === 'mastered' || !c.due_at);
    }
    return state.data_collections.spaced_repetition_queue;
  }, [srsFilter, due, state.data_collections.spaced_repetition_queue]);

  const srsSlice = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(filteredSrs.length / 10));
    const safePage = Math.min(srsPage, maxPage);
    return { safePage, items: filteredSrs.slice((safePage - 1) * 10, safePage * 10) };
  }, [filteredSrs, srsPage]);

  const notesSlice = useMemo(() => {
    const all = state.data_collections.two_column_notes;
    const maxPage = Math.max(1, Math.ceil(all.length / 10));
    const safePage = Math.min(notesPage, maxPage);
    return { safePage, total: all.length, items: all.slice((safePage - 1) * 10, safePage * 10) };
  }, [state.data_collections.two_column_notes, notesPage]);

  const mnSlice = useMemo(() => {
    const all = state.data_collections.mnemonics_cards;
    const maxPage = Math.max(1, Math.ceil(all.length / 10));
    const safePage = Math.min(mnPage, maxPage);
    return { safePage, total: all.length, items: all.slice((safePage - 1) * 10, safePage * 10) };
  }, [state.data_collections.mnemonics_cards, mnPage]);

  const coreToolItems: readonly { id: MemTool; label: string }[] = [
    { id: 'srs', label: `Ôn Ebbinghaus (${due.length})` },
    { id: 'recall', label: 'Active Recall Giấy Trắng' },
    { id: 'kaizen', label: 'Kaizen 6 phút (Cứu nguy)' },
    { id: 'kumon', label: 'Kumon Micro-Step' },
  ];

  const isAdvTool = tool === 'notes' || tool === 'mnemonic';
  const advUnlocked = effectiveLevel >= 3 || previewAllLevels;

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            {!embedded ? (
              <h1 className="text-2xl font-bold text-heading tracking-tight">Xưởng Ghi nhớ & Nén dữ liệu</h1>
            ) : (
              <h2 className="text-lg font-bold text-heading tracking-tight">Ghi nhớ & Ôn tập (Active Recall + Ebbinghaus)</h2>
            )}
            <p className="text-sm text-muted mt-1">
              Chống đường cong quên Ebbinghaus (24h → 3d → 7d → 30d).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-brand-soft text-brand font-semibold">
              {due.length} thẻ đến hạn
            </span>
            <span className="tag">
              Tổng {state.data_collections.spaced_repetition_queue.length} thẻ
            </span>
            {onOpenSources && (
              <button
                type="button"
                onClick={onOpenSources}
                className="btn-secondary text-xs min-h-[34px] px-3 py-1"
              >
                Mở Kho Nguồn cá nhân →
              </button>
            )}
          </div>
        </div>

        <SegmentedTabs
          items={coreToolItems}
          value={isAdvTool ? ('__none__' as MemTool) : tool}
          onChange={setTool}
          ariaLabel="Công cụ ghi nhớ cốt lõi"
        />

        {/* Level 3 Advanced Techniques Collapsible Drawer */}
        <div className="rounded-xl border border-rule bg-card overflow-hidden">
          <button
            type="button"
            aria-expanded={advOpen}
            onClick={() => setAdvOpen((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle transition-colors cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-heading">Kỹ thuật nâng cao (Cấp 3)</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  advUnlocked ? 'bg-violet-ui-soft text-violet-ui' : 'bg-subtle text-muted border border-rule'
                }`}
              >
                {effectiveLevel >= 3 ? 'Đã mở khóa Cấp 3' : previewAllLevels ? 'Đang xem trước mọi cấp' : 'Đề xuất từ Cấp 3 · 2 kỹ thuật'}
              </span>
            </div>
            <IconChevronDown
              className={`w-4 h-4 text-muted shrink-0 transition-transform duration-200 ${advOpen ? 'rotate-180 text-brand' : ''}`}
            />
          </button>
          {advOpen && (
            <div className="px-4 pb-4 pt-3 border-t border-rule bg-subtle space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={tool === 'notes'}
                  onClick={() => setTool('notes')}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    tool === 'notes'
                      ? 'border-brand bg-brand-soft shadow-card'
                      : 'border-rule bg-card hover:border-brand'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-heading">Ghi chú 2 Cột Hẹp</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-ui-soft text-violet-ui">Cấp 3</span>
                  </div>
                  <p className="text-xs text-muted mt-1">Nén kiến thức dạng giấy trắng tương phản cao, quét nhanh 1 ánh nhìn.</p>
                </button>
                <button
                  type="button"
                  aria-pressed={tool === 'mnemonic'}
                  onClick={() => setTool('mnemonic')}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    tool === 'mnemonic'
                      ? 'border-brand bg-brand-soft shadow-card'
                      : 'border-rule bg-card hover:border-brand'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-heading">Liên kết Hình ảnh Kỳ dị</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-ui-soft text-violet-ui">Cấp 3</span>
                  </div>
                  <p className="text-xs text-muted mt-1">Dựng cảnh hành động 3 bước để thuộc công thức và từ vựng trừu tượng.</p>
                </button>
              </div>
              {effectiveLevel < 3 && !previewAllLevels && onEnablePreviewAll && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                  <span>Bạn vẫn có thể mở thử ngay; hoàn thành điều kiện Cấp 3 để dùng thành thạo nhất.</span>
                  <button
                    type="button"
                    onClick={onEnablePreviewAll}
                    className="font-semibold text-brand hover:underline cursor-pointer"
                  >
                    Bật "Xem trước mọi cấp độ"
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* (d) SPACED REPETITION QUEUE */}
      {tool === 'srs' && (
        <section className="space-y-5 max-w-3xl mx-auto">
          {due.length > 0 ? (
            <div className="card p-6 border-t-4 border-t-brand space-y-5">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Đang ôn 1 / {due.length} thẻ đến hạn</span>
                <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand font-semibold">
                  {nextCheckpointLabel(due[0])}
                </span>
              </div>
              <div className="text-lg font-bold text-heading whitespace-pre-line leading-relaxed py-2">
                <MathText text={due[0].front} />
              </div>
              {!revealBack ? (
                <button type="button" onClick={() => setRevealBack(true)} className="btn-primary w-full sm:w-auto">
                  Tự nhớ trong đầu xong → Lật mặt sau
                </button>
              ) : (
                <div className="space-y-4 border-t border-rule pt-4">
                  <div className="text-sm whitespace-pre-line bg-subtle p-4 rounded-xl border-l-4 border-l-brand text-heading leading-relaxed">
                    <MathText text={due[0].back} />
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button type="button" onClick={() => gradeCurrentCard(true)} className="btn bg-ok text-white border-transparent hover:opacity-90">
                      <IconCheck className="w-4 h-4" />
                      Nhớ rõ → Lên mốc tiếp theo
                    </button>
                    <button type="button" onClick={() => gradeCurrentCard(false)} className="btn-danger">
                      Quên / Mơ hồ → Đặt lại 24 giờ
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="callout-ok flex flex-wrap items-center justify-between gap-3">
                <span>Không có thẻ nào quá hạn lúc này. Hệ thống tự nhắc lại đúng 4 mốc cứng: <strong>24 giờ → 3 ngày → 7 ngày → 30 ngày</strong>.</span>
                {state.data_collections.spaced_repetition_queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeAheadIdx(practiceAheadIdx === null ? 0 : (practiceAheadIdx + 1) % state.data_collections.spaced_repetition_queue.length);
                      setRevealBack(false);
                    }}
                    className="btn-secondary text-xs min-h-[36px] px-3 py-1"
                  >
                    {practiceAheadIdx === null ? 'Ôn luyện trước hạn (không đổi mốc)' : 'Thẻ tiếp theo'}
                  </button>
                )}
              </div>
              {practiceAheadIdx !== null && state.data_collections.spaced_repetition_queue[practiceAheadIdx] && (() => {
                const c = state.data_collections.spaced_repetition_queue[practiceAheadIdx];
                return (
                  <div className="card p-5 border-2 border-brand space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>Chế độ ôn trước hạn (không đổi lịch Ebbinghaus)</span>
                      <button type="button" onClick={() => setPracticeAheadIdx(null)} className="underline hover:text-heading cursor-pointer">Đóng</button>
                    </div>
                    <div className="text-base font-bold text-heading whitespace-pre-line"><MathText text={c.front} /></div>
                    {!revealBack ? (
                      <button type="button" onClick={() => setRevealBack(true)} className="btn-primary text-xs">Lật xem đáp án</button>
                    ) : (
                      <div className="text-sm whitespace-pre-line bg-subtle p-3.5 rounded-xl border-l-4 border-l-brand text-heading"><MathText text={c.back} /></div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <Accordion title="Tạo thẻ Active Recall mới" subtitle="Tự động chống trùng lặp và xếp vào mốc đầu 24 giờ">
            <form onSubmit={addSrsCard} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Câu hỏi / Gợi nhớ (Mặt trước)</label>
                  <textarea rows={2} value={newFront} onChange={(e) => setNewFront(e.target.value)} className="input" required />
                </div>
                <div>
                  <label className="label text-xs">Đáp án / Bản chất (Mặt sau)</label>
                  <textarea rows={2} value={newBack} onChange={(e) => setNewBack(e.target.value)} className="input" required />
                </div>
              </div>
              <button type="submit" className="btn-primary text-xs">Thêm vào lịch Ebbinghaus</button>
              {srsMsg && <p className="text-xs font-semibold text-brand">{srsMsg}</p>}
            </form>
          </Accordion>

          {state.data_collections.spaced_repetition_queue.length > 0 && (
            <Accordion title="Toàn bộ hàng đợi thẻ Ebbinghaus" badge={`${filteredSrs.length} thẻ`}>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      ['all', `Tất cả (${state.data_collections.spaced_repetition_queue.length})`],
                      ['due', `Đến hạn (${due.length})`],
                      ['mastered', 'Đã thuộc'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => { setSrsFilter(id); setSrsPage(1); }}
                      className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                        srsFilter === id ? 'bg-brand text-white border-brand' : 'bg-subtle border-rule text-body hover:text-heading'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {srsSlice.items.length === 0 ? (
                  <p className="text-xs text-muted">Không có thẻ nào trong bộ lọc này.</p>
                ) : (
                  <div className="divide-y divide-rule text-xs">
                    {srsSlice.items.map((c) => (
                      <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-heading"><MathText text={c.front.slice(0, 90)} /></span>
                        <div className="flex items-center gap-2 text-muted shrink-0">
                          <span className="tag">{nextCheckpointLabel(c)}</span>
                          <span>{c.due_at ? `Hạn: ${formatDueLocal(c.due_at)}` : 'Hoàn tất'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Pagination page={srsSlice.safePage} totalItems={filteredSrs.length} pageSize={10} onPageChange={setSrsPage} />
              </div>
            </Accordion>
          )}
        </section>
      )}

      {/* (a) ACTIVE RECALL BLANK SHEET */}
      {tool === 'recall' && (
        <section className="space-y-4 max-w-3xl mx-auto">
          <div className="callout text-xs">
            <strong>Khung Giấy Trắng (Active Recall):</strong> Dán đoạn lý thuyết → ẩn tài liệu → gõ mọi thứ nhớ ra → so sánh để lộ đúng phần thiếu.
          </div>
          <div className="paper-reading rounded-2xl p-6 space-y-4">
            {!hiddenRef ? (
              <div className="space-y-3">
                <label className="label">1. Dán hoặc gõ đoạn kiến thức gốc cần ghi nhớ</label>
                <textarea rows={5} value={refText} onChange={(e) => setRefText(e.target.value)} placeholder="Dán đoạn định nghĩa, công thức, ý chính bài học..." className="input" />
                <button type="button" disabled={refText.trim().length < 10} onClick={() => { setHiddenRef(true); setCompared(false); }} className="btn-primary">
                  Ẩn tài liệu — Tự truy xuất trên giấy trắng
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="label mb-0">2. Gõ lại toàn bộ kiến thức bạn nhớ ra (tài liệu gốc đang ẩn)</label>
                  <button type="button" onClick={() => setHiddenRef(false)} className="text-xs underline text-muted hover:text-heading cursor-pointer">Hiện lại tài liệu gốc</button>
                </div>
                <textarea rows={6} value={recalledText} onChange={(e) => setRecalledText(e.target.value)} placeholder="Viết tự do bằng lời của bạn..." className="input" />
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setCompared(true)} className="btn-primary">So sánh đối chiếu phần thiếu</button>
                  <button type="button" onClick={saveRecallGapToSrs} className="btn-secondary">Lưu thành thẻ Ebbinghaus</button>
                </div>
                {recallMsg && <p className="text-xs font-semibold text-ok">{recallMsg}</p>}
                {compared && recallOverlap && (
                  <div className="grid sm:grid-cols-2 gap-4 rounded-xl border border-rule bg-subtle p-4 text-xs">
                    <div>
                      <div className="font-bold text-heading mb-1.5">Đối chiếu trực tiếp (xanh = nhớ · đỏ = thiếu)</div>
                      <p className="whitespace-pre-line leading-relaxed text-heading">
                        {recallOverlap.diffTokens.map((t, i) =>
                          !t.isWord ? (
                            <span key={i}>{t.tok}</span>
                          ) : t.matched ? (
                            <span key={i} className="bg-ok-soft text-ok px-0.5 rounded">{t.tok}</span>
                          ) : (
                            <span key={i} className="bg-bad-soft text-bad underline font-semibold px-0.5 rounded">{t.tok}</span>
                          ),
                        )}
                      </p>
                    </div>
                    <div className="space-y-2">
                      <div className="font-bold text-heading">Độ phủ từ khóa: <span className="text-brand">{recallOverlap.hitPct}%</span></div>
                      {recallOverlap.missing.length > 0 ? (
                        <div>
                          <div className="font-semibold text-bad">Từ khóa bị bỏ sót cần học lại:</div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {recallOverlap.missing.map((w) => (
                              <span key={w} className="px-2 py-0.5 rounded-full bg-bad-soft text-bad font-semibold">{w}</span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-ok font-semibold">Bạn đã truy xuất đủ các từ khóa chính!</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* (b) DUAL-COLUMN NARROW NOTES — Strictly pure-white #FFFFFF + #0F172A */}
      {tool === 'notes' && (
        <section className="space-y-5 max-w-3xl mx-auto">
          <div className="callout text-xs">
            <strong>Ghi chép 2 Cột Hẹp (giấy trắng tương phản cao):</strong> Mỗi cột hẹp giúp mắt quét trọn dòng chỉ trong một ánh nhìn, giảm mỏi mắt kể cả khi dùng Dark Mode.
          </div>
          <form onSubmit={saveTwoColNote} className="paper-reading rounded-2xl p-6 space-y-4">
            <div>
              <label className="label text-xs">Tiêu đề trang ghi chú</label>
              <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="VD: Chương 2 · Động lực học chất điểm" className="input" required />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label text-xs">Cột trái (Khái niệm / Câu hỏi gợi nhớ)</label>
                <textarea rows={6} value={noteLeft} onChange={(e) => setNoteLeft(e.target.value)} className="input font-normal" placeholder="Mỗi ý 1 dòng ngắn..." />
              </div>
              <div>
                <label className="label text-xs">Cột phải (Bản chất / Ví dụ / Bẫy)</label>
                <textarea rows={6} value={noteRight} onChange={(e) => setNoteRight(e.target.value)} className="input font-normal" placeholder="Viết gọn đối xứng với cột trái..." />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary text-xs">
                {editingNoteId ? 'Cập nhật ghi chú' : 'Lưu trang ghi chú 2 cột hẹp'}
              </button>
              {editingNoteId && (
                <button
                  type="button"
                  onClick={() => { setEditingNoteId(null); setNoteTitle(''); setNoteLeft(''); setNoteRight(''); }}
                  className="btn-ghost text-xs"
                >
                  Hủy sửa
                </button>
              )}
            </div>
          </form>

          <div className="space-y-4">
            {notesSlice.items.map((n) => (
              <article key={n.id} className="paper-reading rounded-2xl p-5">
                <div className="flex items-center justify-between border-b border-rule pb-2.5 mb-3">
                  <h3 className="font-bold text-base text-heading">{n.title}</h3>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setNoteTitle(n.title);
                        setNoteLeft(n.left);
                        setNoteRight(n.right);
                      }}
                      className="text-brand underline font-semibold cursor-pointer"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((st) => ({
                          ...st,
                          data_collections: { ...st.data_collections, two_column_notes: st.data_collections.two_column_notes.filter((x) => x.id !== n.id) },
                        }))
                      }
                      className="text-muted hover:text-bad cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm text-heading divide-x divide-rule leading-relaxed">
                  <div className="whitespace-pre-line pr-2">{n.left}</div>
                  <div className="whitespace-pre-line pl-4">{n.right}</div>
                </div>
              </article>
            ))}
            <Pagination page={notesSlice.safePage} totalItems={notesSlice.total} pageSize={10} onPageChange={setNotesPage} />
          </div>
        </section>
      )}

      {/* (c) BIZARRE MNEMONICS 3-STEP BUILDER */}
      {tool === 'mnemonic' && (
        <section className="space-y-5 max-w-3xl mx-auto">
          <div className="callout-violet text-xs flex items-center gap-2">
            <IconSparkles className="w-4 h-4 text-violet-ui shrink-0" />
            <span><strong>Liên kết Hình ảnh Kỳ dị (3 bước):</strong> Não nhớ cảnh hành động phóng đại, hài hước tốt hơn nhiều lần chữ khô khan.</span>
          </div>
          <form onSubmit={saveMnemonic} className="card p-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Bước 1 · Khái niệm / Công thức / Từ vựng</label>
                <input value={mnConcept} onChange={(e) => setMnConcept(e.target.value)} placeholder="VD: Mitosis / Ubiquitous / F = m·a" className="input" required />
              </div>
              <div>
                <label className="label text-xs">Ý nghĩa chuẩn</label>
                <input value={mnMeaning} onChange={(e) => setMnMeaning(e.target.value)} placeholder="VD: Có mặt ở khắp mọi nơi" className="input" />
              </div>
            </div>
            <div>
              <label className="label text-xs">Bước 2 · Vật thể / âm thanh đồng âm gợi hình</label>
              <input value={mnImage} onChange={(e) => setMnImage(e.target.value)} placeholder="VD: Ubiquitous → 'Ủy ban quýt'" className="input" />
            </div>
            <div>
              <label className="label text-xs">Bước 3 · Dựng 1 cảnh hành động kỳ dị, phóng đại</label>
              <textarea rows={2} value={mnScene} onChange={(e) => setMnScene(e.target.value)} placeholder="VD: Mở tủ lạnh, mở cặp đâu đâu cũng thấy quả quýt mặc vest đang họp..." className="input" required />
            </div>
            <button type="submit" className="btn-primary text-xs">Lưu thẻ Liên kết & Nạp lịch Ebbinghaus</button>
            {mnMsg && <p className="text-xs font-semibold text-ok">{mnMsg}</p>}
          </form>

          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-4">
              {mnSlice.items.map((m) => (
              <article key={m.id} className="card p-4 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm text-heading">
                    {m.concept} {m.meaning && <span className="font-normal text-muted">— {m.meaning}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: { ...st.data_collections, mnemonics_cards: st.data_collections.mnemonics_cards.filter((x) => x.id !== m.id) },
                      }))
                    }
                    className="text-muted hover:text-bad cursor-pointer shrink-0"
                    aria-label={`Xóa thẻ ${m.concept}`}
                  >
                    Xóa
                  </button>
                </div>
                {m.image && <div className="text-violet-ui font-medium">Hình gợi: {m.image}</div>}
                <p className="text-body leading-relaxed">{m.bizarre_scene}</p>
              </article>
            ))}
            </div>
            <Pagination page={mnSlice.safePage} totalItems={mnSlice.total} pageSize={10} onPageChange={setMnPage} />
          </div>
        </section>
      )}

      {/* (e) KAIZEN 6-MINUTE RESCUE MODE */}
      {tool === 'kaizen' && (
        <section className="card p-8 max-w-xl mx-auto text-center space-y-5">
          <div>
            <h2 className="text-xl font-bold text-heading">Chế độ Cứu nguy Kaizen 6 phút</h2>
            <p className="text-sm text-muted mt-1">
              2p Active Recall + 2p Spaced Repetition + 2p Luyện tập để giữ chuỗi Seinfeld sống sót.
            </p>
          </div>
          <div className="inline-flex px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
            {kaizenStage}
          </div>
          <div className="flex justify-center">
            <div className="relative w-[196px] h-[196px] flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200" aria-hidden="true">
                <circle cx="100" cy="100" r={KAIZEN_RADIUS} fill="none" stroke="var(--border-subtle)" strokeWidth="10" />
                <circle
                  cx="100"
                  cy="100"
                  r={KAIZEN_RADIUS}
                  fill="none"
                  stroke={kaizenSec === 0 ? 'var(--accent-emerald)' : 'var(--accent-primary)'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={KAIZEN_CIRCUMFERENCE}
                  strokeDashoffset={kaizenDashOffset}
                  style={{ transition: kaizenRunning ? 'stroke-dashoffset 0.25s linear' : 'stroke-dashoffset 0.35s ease' }}
                />
              </svg>
              <div className="absolute text-4xl font-bold tabular-nums text-heading">
                {String(Math.floor(kaizenSec / 60)).padStart(2, '0')}:{String(kaizenSec % 60).padStart(2, '0')}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {!kaizenRunning ? (
              <button type="button" onClick={() => setKaizenRunning(true)} className="btn-hero px-6">
                <IconPlay className="w-4 h-4" />
                Bắt đầu 6 phút
              </button>
            ) : (
              <button type="button" onClick={() => setKaizenRunning(false)} className="btn-secondary px-6">
                <IconPause className="w-4 h-4" />
                Tạm dừng
              </button>
            )}
            <button type="button" onClick={() => { setKaizenRunning(false); setKaizenSec(360); }} className="btn-ghost text-xs">
              <IconReset className="w-4 h-4" />
              Đặt lại
            </button>
          </div>
          {kaizenSec === 0 && <div className="callout-ok text-xs font-bold">Hoàn thành Kaizen 6 phút! Chuỗi Seinfeld hôm nay đã được bảo vệ.</div>}
        </section>
      )}

      {/* (f) KUMON MICRO-STEP */}
      {tool === 'kumon' && (
        <section className="space-y-5 max-w-3xl mx-auto">
          <div className="callout text-xs">
            <strong>Kumon Micro-Step:</strong> Chia mục tiêu lớn thành các bước cực nhỏ. Nguyên tắc: <strong>ôn 2 phút bài hôm qua</strong> trước khi mở khóa bước hôm nay.
          </div>

          <Accordion title="Tạo lộ trình Kumon mới" defaultOpen={state.data_collections.kumon_goals.length === 0}>
            <form onSubmit={addKumonGoal} className="space-y-3">
              <div>
                <label className="label text-xs">Mục tiêu lớn cần chia nhỏ</label>
                <input value={kumonTitle} onChange={(e) => setKumonTitle(e.target.value)} placeholder="VD: Làm chủ 5 dạng bài Hàm số bậc hai" className="input" required />
              </div>
              <div>
                <label className="label text-xs">Danh sách bước nhỏ (mỗi dòng 1 bước làm trong 10–15 phút)</label>
                <textarea rows={4} value={kumonStepsRaw} onChange={(e) => setKumonStepsRaw(e.target.value)} placeholder={"Bước 1: Tìm tọa độ đỉnh & trục đối xứng (5 bài)\nBước 2: Lập bảng biến thiên (5 bài)\nBước 3: Tìm GTLN/GTNN trên đoạn (5 bài)"} className="input" required />
              </div>
              <button type="submit" className="btn-primary text-xs">Tạo lộ trình Kumon</button>
            </form>
          </Accordion>

          {state.data_collections.kumon_goals.map((g) => {
            const reviewedToday = g.last_review_date === today;
            return (
              <article key={g.id} className="card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-base text-heading">{g.title}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: {
                          ...st.data_collections,
                          kumon_goals: st.data_collections.kumon_goals.map((x) => (x.id === g.id ? { ...x, last_review_date: today } : x)),
                        },
                      }))
                    }
                    className={`btn-secondary text-xs min-h-[36px] px-3 ${reviewedToday ? 'border-ok bg-ok-soft text-ok' : ''}`}
                  >
                    {reviewedToday ? '✓ Đã ôn 2 phút bài hôm qua' : 'Xác nhận đã ôn 2 phút bài hôm qua'}
                  </button>
                </div>
                <ul className="space-y-2 text-sm">
                  {g.steps.map((s) => (
                    <li key={s.id}>
                      <label className={`flex items-center gap-2.5 text-heading ${reviewedToday ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}>
                        <input
                          type="checkbox"
                          disabled={!reviewedToday}
                          checked={s.done}
                          onChange={() =>
                            onUpdateState((st) => ({
                              ...st,
                              data_collections: {
                                ...st.data_collections,
                                kumon_goals: st.data_collections.kumon_goals.map((x) =>
                                  x.id === g.id
                                    ? { ...x, steps: x.steps.map((stItem) => (stItem.id === s.id ? { ...stItem, done: !stItem.done, done_at: new Date().toISOString() } : stItem)) }
                                    : x,
                                ),
                              },
                            }))
                          }
                        />
                        <span className={s.done ? 'line-through text-muted' : ''}>{s.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
