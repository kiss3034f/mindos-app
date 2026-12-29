// Tab 4 — Xưởng Ghi nhớ & Nén dữ liệu
// Tools: (a) Active Recall Blank Sheet, (b) Dual-Column Narrow Notes, (c) Bizarre Mnemonics 3-Step Builder,
// (d) Ebbinghaus Spaced Repetition Queue (24h-3d-7d-30d), (e) Kaizen 6-Minute Rescue Mode, (f) Kumon Micro-Step.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MindState } from '../state/schema';
import { createCard, dueCards, formatDueLocal, nextCheckpointLabel, reviewCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { todayISO, uid } from '../engine/time';

type MemTool = 'srs' | 'recall' | 'notes' | 'mnemonic' | 'kaizen' | 'kumon';

export function Tab4Memory({
  state,
  onUpdateState,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
}) {
  const [tool, setTool] = useState<MemTool>('srs');
  const today = todayISO();

  // SRS state
  const due = useMemo(() => dueCards(state.data_collections.spaced_repetition_queue), [state.data_collections.spaced_repetition_queue]);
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

  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4 space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Xưởng Ghi nhớ & Nén dữ liệu</h1>
          <p className="text-sm text-coal mt-1">
            Chống đường cong quên Ebbinghaus · Thẻ đến hạn hôm nay: <strong>{due.length}</strong> / Tổng thẻ: <strong>{state.data_collections.spaced_repetition_queue.length}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['srs', `Ôn Ebbinghaus (${due.length})`],
              ['recall', 'Active Recall Giấy Trắng'],
              ['notes', 'Ghi chú 2 Cột Hẹp'],
              ['mnemonic', 'Liên kết Hình ảnh Kỳ dị'],
              ['kaizen', 'Kaizen 6 phút (Cứu nguy)'],
              ['kumon', 'Kumon Micro-Step'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`px-3 py-2 text-xs font-semibold border cursor-pointer ${
                tool === id ? 'bg-ink text-paper border-ink' : 'border-rule text-coal hover:border-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* (d) SPACED REPETITION QUEUE */}
      {tool === 'srs' && (
        <section className="space-y-6">
          {due.length > 0 ? (
            <div className="border-2 border-ink p-5 space-y-4">
              <div className="flex justify-between text-xs text-coal">
                <span>Đang ôn 1 / {due.length} thẻ đến hạn</span>
                <span className="tag font-semibold text-ink">{nextCheckpointLabel(due[0])}</span>
              </div>
              <div className="text-base font-bold whitespace-pre-line">{due[0].front}</div>
              {!revealBack ? (
                <button type="button" onClick={() => setRevealBack(true)} className="btn-primary">
                  Tự nhớ trong đầu xong → Lật mặt sau
                </button>
              ) : (
                <div className="space-y-4 border-t border-rule pt-4">
                  <div className="text-sm whitespace-pre-line bg-mist p-3 border-l-4 border-cobalt">{due[0].back}</div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => gradeCurrentCard(true)} className="btn-primary">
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
            <div className="space-y-3">
              <div className="callout-ok flex flex-wrap items-center justify-between gap-2">
                <span>Không có thẻ nào quá hạn lúc này. Hệ thống tự nhắc lại đúng 4 mốc cứng: <strong>24 giờ → 3 ngày → 7 ngày → 30 ngày</strong>.</span>
                {state.data_collections.spaced_repetition_queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeAheadIdx(practiceAheadIdx === null ? 0 : (practiceAheadIdx + 1) % state.data_collections.spaced_repetition_queue.length);
                      setRevealBack(false);
                    }}
                    className="btn-secondary text-xs min-h-[34px] px-3 py-1"
                  >
                    {practiceAheadIdx === null ? 'Ôn luyện trước hạn (không đổi mốc)' : 'Thẻ tiếp theo'}
                  </button>
                )}
              </div>
              {practiceAheadIdx !== null && state.data_collections.spaced_repetition_queue[practiceAheadIdx] && (() => {
                const c = state.data_collections.spaced_repetition_queue[practiceAheadIdx];
                return (
                  <div className="border-2 border-cobalt p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs text-coal">
                      <span>Chế độ ôn trước hạn (không làm thay đổi lịch Ebbinghaus)</span>
                      <button type="button" onClick={() => setPracticeAheadIdx(null)} className="underline">Đóng</button>
                    </div>
                    <div className="text-base font-bold whitespace-pre-line">{c.front}</div>
                    {!revealBack ? (
                      <button type="button" onClick={() => setRevealBack(true)} className="btn-primary text-xs">Lật xem đáp án</button>
                    ) : (
                      <div className="text-sm whitespace-pre-line bg-mist p-3 border-l-4 border-cobalt">{c.back}</div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <form onSubmit={addSrsCard} className="border border-rule p-4 space-y-3">
            <h2 className="text-base font-bold">Tạo thẻ Active Recall mới (tự chống trùng lặp)</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Câu hỏi / Gợi nhớ (Mặt trước)</label>
                <textarea rows={2} value={newFront} onChange={(e) => setNewFront(e.target.value)} className="input text-sm" required />
              </div>
              <div>
                <label className="label text-xs">Đáp án / Bản chất (Mặt sau)</label>
                <textarea rows={2} value={newBack} onChange={(e) => setNewBack(e.target.value)} className="input text-sm" required />
              </div>
            </div>
            <button type="submit" className="btn-secondary text-xs">Thêm vào lịch Ebbinghaus</button>
            {srsMsg && <p className="text-xs font-semibold text-cobalt">{srsMsg}</p>}
          </form>

          {state.data_collections.spaced_repetition_queue.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Toàn bộ kho thẻ ({state.data_collections.spaced_repetition_queue.length})</h3>
              <div className="divide-y divide-rule border border-rule text-xs">
                {state.data_collections.spaced_repetition_queue.slice(0, 20).map((c) => (
                  <div key={c.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">{c.front.slice(0, 90)}</span>
                    <div className="flex items-center gap-2 text-coal">
                      <span className="tag">{nextCheckpointLabel(c)}</span>
                      <span>{c.due_at ? `Hạn: ${formatDueLocal(c.due_at)}` : 'Hoàn tất'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* (a) ACTIVE RECALL BLANK SHEET */}
      {tool === 'recall' && (
        <section className="space-y-4">
          <div className="callout text-xs">
            <strong>Khung Giấy Trắng (Active Recall):</strong> Dán đoạn lý thuyết → bấm <em>"Ẩn tài liệu — Tự truy xuất"</em> → gõ mọi thứ bạn nhớ ra → so sánh để lộ đúng phần thiếu.
          </div>
          {!hiddenRef ? (
            <div className="space-y-3">
              <label className="label">1. Dán hoặc gõ đoạn kiến thức gốc cần ghi nhớ</label>
              <textarea rows={5} value={refText} onChange={(e) => setRefText(e.target.value)} placeholder="Dán đoạn định nghĩa, công thức, ý chính bài học..." className="input text-sm" />
              <button type="button" disabled={refText.trim().length < 10} onClick={() => { setHiddenRef(true); setCompared(false); }} className="btn-primary">
                Ẩn tài liệu — Tự truy xuất trên giấy trắng
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="label mb-0">2. Gõ lại toàn bộ kiến thức bạn nhớ ra (tài liệu gốc đang ẩn)</label>
                <button type="button" onClick={() => setHiddenRef(false)} className="text-xs underline text-coal cursor-pointer">Hiện lại tài liệu gốc</button>
              </div>
              <textarea rows={6} value={recalledText} onChange={(e) => setRecalledText(e.target.value)} placeholder="Viết tự do bằng lời của bạn..." className="input text-sm" />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setCompared(true)} className="btn-primary">So sánh đối chiếu phần thiếu</button>
                <button type="button" onClick={saveRecallGapToSrs} className="btn-secondary">Lưu thành thẻ Ebbinghaus</button>
              </div>
              {recallMsg && <p className="text-xs font-semibold text-ok">{recallMsg}</p>}
              {compared && recallOverlap && (
                <div className="grid sm:grid-cols-2 gap-4 border border-rule p-4 text-xs">
                  <div>
                    <div className="font-bold mb-1.5">Đối chiếu trực tiếp (xanh = nhớ · đỏ gạch chân = thiếu)</div>
                    <p className="whitespace-pre-line leading-relaxed text-ink">
                      {recallOverlap.diffTokens.map((t, i) =>
                        !t.isWord ? (
                          <span key={i}>{t.tok}</span>
                        ) : t.matched ? (
                          <span key={i} className="bg-ok-soft text-ok px-0.5">{t.tok}</span>
                        ) : (
                          <span key={i} className="bg-bad-soft text-bad underline font-semibold px-0.5">{t.tok}</span>
                        ),
                      )}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="font-bold">Độ phủ từ khóa: <span className="text-cobalt">{recallOverlap.hitPct}%</span></div>
                    {recallOverlap.missing.length > 0 ? (
                      <div>
                        <div className="font-semibold text-bad">Từ khóa bị bỏ sót cần học lại:</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {recallOverlap.missing.map((w) => (
                            <span key={w} className="tag border-bad text-bad bg-bad-soft">{w}</span>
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
        </section>
      )}

      {/* (b) DUAL-COLUMN NARROW NOTES */}
      {tool === 'notes' && (
        <section className="space-y-5">
          <div className="callout text-xs">
            <strong>Ghi chép 2 Cột Hẹp (chữ đen nền trắng):</strong> Mỗi cột hẹp giúp mắt quét trọn bề ngang dòng chỉ trong một ánh nhìn, tăng tốc đọc lại và giảm mỏi mắt.
          </div>
          <form onSubmit={saveTwoColNote} className="border border-rule p-4 space-y-3">
            <div>
              <label className="label text-xs">Tiêu đề trang ghi chú</label>
              <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="VD: Chương 2 · Động lực học chất điểm" className="input text-sm" required />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
              <div>
                <label className="label text-xs">Cột trái (Khái niệm / Câu hỏi gợi nhớ)</label>
                <textarea rows={6} value={noteLeft} onChange={(e) => setNoteLeft(e.target.value)} className="input text-sm font-normal" placeholder="Mỗi ý 1 dòng ngắn..." />
              </div>
              <div>
                <label className="label text-xs">Cột phải (Bản chất / Ví dụ / Bẫy)</label>
                <textarea rows={6} value={noteRight} onChange={(e) => setNoteRight(e.target.value)} className="input text-sm font-normal" placeholder="Viết gọn đối xứng với cột trái..." />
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
            {state.data_collections.two_column_notes.map((n) => (
              <article key={n.id} className="border-2 border-ink bg-paper p-4 max-w-2xl">
                <div className="flex items-center justify-between border-b border-rule pb-2 mb-3">
                  <h3 className="font-bold text-base text-ink">{n.title}</h3>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setNoteTitle(n.title);
                        setNoteLeft(n.left);
                        setNoteRight(n.right);
                      }}
                      className="text-cobalt underline font-semibold cursor-pointer"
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
                      className="text-coal hover:text-bad cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm text-ink divide-x divide-rule">
                  <div className="whitespace-pre-line pr-2">{n.left}</div>
                  <div className="whitespace-pre-line pl-4">{n.right}</div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* (c) BIZARRE MNEMONICS 3-STEP BUILDER */}
      {tool === 'mnemonic' && (
        <section className="space-y-5">
          <div className="callout text-xs">
            <strong>Phòng Liên kết Hình ảnh Kỳ dị (3 bước):</strong> Não nhớ cảnh hành động phi logic, phóng đại, hài hước/gây sốc tốt hơn nhiều lần so với chữ khô khan.
          </div>
          <form onSubmit={saveMnemonic} className="border border-rule p-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Bước 1 · Khái niệm / Công thức / Từ vựng khô khan</label>
                <input value={mnConcept} onChange={(e) => setMnConcept(e.target.value)} placeholder="VD: Mitosis / Ubiquitous / F = m·a" className="input text-sm" required />
              </div>
              <div>
                <label className="label text-xs">Ý nghĩa chuẩn</label>
                <input value={mnMeaning} onChange={(e) => setMnMeaning(e.target.value)} placeholder="VD: Có mặt ở khắp mọi nơi" className="input text-sm" />
              </div>
            </div>
            <div>
              <label className="label text-xs">Bước 2 · Chọn vật thể / âm thanh đồng âm gợi hình</label>
              <input value={mnImage} onChange={(e) => setMnImage(e.target.value)} placeholder="VD: Ubiquitous → 'Ủy ban quýt' — hàng triệu quả quýt mặc vest" className="input text-sm" />
            </div>
            <div>
              <label className="label text-xs">Bước 3 · Dựng 1 cảnh hành động kỳ dị, phóng đại, có chuyển động</label>
              <textarea rows={2} value={mnScene} onChange={(e) => setMnScene(e.target.value)} placeholder="VD: Mở tủ lạnh, mở cặp, mở trần nhà đâu đâu cũng thấy quả quýt mặc vest đang họp ủy ban..." className="input text-sm" required />
            </div>
            <button type="submit" className="btn-primary text-xs">Lưu thẻ Liên kết & Nạp lịch Ebbinghaus</button>
            {mnMsg && <p className="text-xs font-semibold text-ok">{mnMsg}</p>}
          </form>

          <div className="grid sm:grid-cols-2 gap-3">
            {state.data_collections.mnemonics_cards.map((m) => (
              <article key={m.id} className="border border-rule p-3 space-y-1 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm text-ink">{m.concept} {m.meaning && <span className="font-normal text-coal">— {m.meaning}</span>}</div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: { ...st.data_collections, mnemonics_cards: st.data_collections.mnemonics_cards.filter((x) => x.id !== m.id) },
                      }))
                    }
                    className="text-coal hover:text-bad cursor-pointer shrink-0"
                    aria-label={`Xóa thẻ ${m.concept}`}
                  >
                    Xóa
                  </button>
                </div>
                {m.image && <div className="text-cobalt"><strong>Hình gợi:</strong> {m.image}</div>}
                <p className="text-ink">{m.bizarre_scene}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* (e) KAIZEN 6-MINUTE RESCUE MODE */}
      {tool === 'kaizen' && (
        <section className="border-2 border-ink p-6 space-y-4 max-w-xl">
          <h2 className="text-lg font-bold">Chế độ Cứu nguy Kaizen 6 phút (Không bao giờ đứt chuỗi)</h2>
          <p className="text-sm text-coal">Ngày quá bận hoặc kiệt sức? Chỉ cần hoàn thành đúng 6 phút để giữ chuỗi Seinfeld sống sót: <strong>2p Active Recall + 2p Spaced Repetition + 2p Luyện tập chủ đích</strong>.</p>
          <div className="text-xs font-bold text-cobalt">{kaizenStage}</div>
          <div className="text-5xl font-bold tabular-nums">
            {String(Math.floor(kaizenSec / 60)).padStart(2, '0')}:{String(kaizenSec % 60).padStart(2, '0')}
          </div>
          <div className="flex flex-wrap gap-2">
            {!kaizenRunning ? (
              <button type="button" onClick={() => setKaizenRunning(true)} className="btn-primary">Bắt đầu 6 phút</button>
            ) : (
              <button type="button" onClick={() => setKaizenRunning(false)} className="btn-secondary">Tạm dừng</button>
            )}
            <button type="button" onClick={() => { setKaizenRunning(false); setKaizenSec(360); }} className="btn-ghost text-xs">Đặt lại</button>
          </div>
          {kaizenSec === 0 && <div className="callout-ok text-xs font-bold">Hoàn thành Kaizen 6 phút! Chuỗi Seinfeld hôm nay đã được bảo vệ.</div>}
        </section>
      )}

      {/* (f) KUMON MICRO-STEP */}
      {tool === 'kumon' && (
        <section className="space-y-5">
          <div className="callout text-xs">
            <strong>Kumon Micro-Step:</strong> Chia mục tiêu lớn thành các bước cực nhỏ vừa sức. Nguyên tắc bắt buộc: <strong>ôn 2 phút bài hôm qua</strong> trước khi mở khóa bước hôm nay.
          </div>
          <form onSubmit={addKumonGoal} className="border border-rule p-4 space-y-3">
            <div>
              <label className="label text-xs">Mục tiêu lớn cần chia nhỏ</label>
              <input value={kumonTitle} onChange={(e) => setKumonTitle(e.target.value)} placeholder="VD: Làm chủ 5 dạng bài Hàm số bậc hai" className="input text-sm" required />
            </div>
            <div>
              <label className="label text-xs">Danh sách bước nhỏ (mỗi dòng 1 bước làm trong 10–15 phút)</label>
              <textarea rows={4} value={kumonStepsRaw} onChange={(e) => setKumonStepsRaw(e.target.value)} placeholder={"Bước 1: Tìm tọa độ đỉnh & trục đối xứng (5 bài)\nBước 2: Lập bảng biến thiên (5 bài)\nBước 3: Tìm GTLN/GTNN trên đoạn (5 bài)"} className="input text-sm" required />
            </div>
            <button type="submit" className="btn-primary text-xs">Tạo lộ trình Kumon</button>
          </form>

          {state.data_collections.kumon_goals.map((g) => {
            const reviewedToday = g.last_review_date === today;
            return (
              <article key={g.id} className="border border-rule p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-base">{g.title}</h3>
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
                <ul className="space-y-1.5 text-sm">
                  {g.steps.map((s) => (
                    <li key={s.id}>
                      <label className={`flex items-center gap-2 ${reviewedToday ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'}`}>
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
                        <span className={s.done ? 'line-through text-coal' : ''}>{s.text}</span>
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
