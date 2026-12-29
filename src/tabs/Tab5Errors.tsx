// Tab 5 — Sổ Lỗi Sai 20/80 & Kiểm chứng Holdout 20%
// Strictly separates Holdout 20% (dataset_split === 'holdout_test') for unbiased progress measurement.
import React, { useMemo, useState } from 'react';
import { BLOOM_LABEL, type Question, type Track } from '../data/types';
import { ROOT_CAUSE_LABEL, type ContentReport, type DiagAnswer, type MindState, type RootCause } from '../state/schema';
import { scoreDiagnostic } from '../engine/calibration';
import { createCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { uid } from '../engine/time';
import { ReportErrorButton, SourceBadge } from '../components/Common';

export function Tab5Errors({
  state,
  holdoutPool,
  onUpdateState,
  onReportError,
}: {
  state: MindState;
  holdoutPool: Question[];
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  onReportError: (r: ContentReport) => void;
}) {
  const [filterCause, setFilterCause] = useState<'all' | RootCause>('all');
  const [newErrText, setNewErrText] = useState('');
  const [newErrTopic, setNewErrTopic] = useState('');
  const [newErrCause, setNewErrCause] = useState<RootCause>('misread');
  const [newErrNote, setNewErrNote] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Independent Holdout 20% test state
  const [testing, setTesting] = useState(false);
  const [hChoices, setHChoices] = useState<Record<string, number>>({});
  const [hUnsure, setHUnsure] = useState<Record<string, boolean>>({});
  const [lastResult, setLastResult] = useState<{ score10: number; l1: number; l2: number; l3: number; answers: DiagAnswer[] } | null>(null);

  const errors = state.data_collections.error_log_20_80;
  const activeErrors = useMemo(() => errors.filter((e) => !e.resolved), [errors]);

  // Pareto 20/80: top 20% recurring errors (at least top 3 if present)
  const topPareto = useMemo(() => {
    const sorted = [...activeErrors].sort((a, b) => b.occurrences - a.occurrences);
    const take = Math.max(3, Math.ceil(sorted.length * 0.2));
    return sorted.slice(0, take);
  }, [activeErrors]);

  const causeCounts = useMemo(() => {
    const c: Record<RootCause, number> = { foundation: 0, misread: 0, reasoning: 0, bias: 0, unclassified: 0 };
    for (const e of activeErrors) c[e.root_cause] += e.occurrences;
    return c;
  }, [activeErrors]);

  const visibleErrors = useMemo(
    () => (filterCause === 'all' ? errors : errors.filter((e) => e.root_cause === filterCause)),
    [errors, filterCause],
  );

  const addManualError = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newErrText.trim()) return;
    const key = normalizeKey(`${newErrTopic} ${newErrText}`);
    const isDup = state.data_collections.error_log_20_80.some((x) => x.key === key);
    onUpdateState((st) => {
      const card = createCard({
        front: `[Lỗi sai · ${newErrTopic.trim() || 'Chung'}] ${newErrText.trim()}`,
        back: `Nguyên nhân: ${ROOT_CAUSE_LABEL[newErrCause]}. Ghi chú sửa: ${newErrNote.trim() || 'Kiểm tra lại bước giải.'}`,
        source: 'error',
      });
      const up = upsertByKey(
        st.data_collections.error_log_20_80,
        {
          id: uid('err'),
          key,
          text: newErrText.trim(),
          topic: newErrTopic.trim() || 'Chung',
          track: (st.profile.track as Track) || '',
          root_cause: newErrCause,
          origin: 'manual',
          unsure: false,
          note: newErrNote.trim(),
          occurrences: 1,
          created_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
          srs_card_id: card.id,
          resolved: false,
        },
        (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: new Date().toISOString(), resolved: false }),
      );
      return {
        ...st,
        data_collections: {
          ...st.data_collections,
          error_log_20_80: up.list,
          spaced_repetition_queue: upsertByKey(st.data_collections.spaced_repetition_queue, card).list,
        },
      };
    });
    setErrMsg(isDup ? 'Lỗi này đã có trong sổ — đã tự tăng số lần lặp (+1) thay vì tạo bản trùng.' : 'Đã thêm vào Sổ Lỗi Sai 20/80 & lên lịch ôn Ebbinghaus (+24h).');
    setNewErrText('');
    setNewErrNote('');
  };

  const submitHoldout = () => {
    const answers: DiagAnswer[] = holdoutPool.map((q) => {
      const chosen = hChoices[q.id] ?? -1;
      return {
        question_id: q.id,
        bloom_level: q.bloom_level,
        chosen,
        correct: chosen === q.answer_index,
        unsure: Boolean(hUnsure[q.id]),
      };
    });
    const scored = scoreDiagnostic(answers);
    const run = {
      id: uid('ho'),
      track: (state.profile.track as Track) || 'THPT_TLH',
      taken_at: new Date().toISOString(),
      answers,
      level1_pct: scored.level1_pct,
      level2_pct: scored.level2_pct,
      level3_pct: scored.level3_pct,
      score10: scored.actual10,
    };

    onUpdateState((st) => {
      let nextErrors = st.data_collections.error_log_20_80;
      let nextSrs = st.data_collections.spaced_repetition_queue;
      for (const a of answers) {
        if (!a.correct || a.unsure) {
          const q = holdoutPool.find((x) => x.id === a.question_id);
          if (!q) continue;
          const key = normalizeKey(q.id + ' ' + q.topic);
          const card = createCard({
            front: `[Holdout · ${q.subject} · ${q.topic}] ${q.stem.slice(0, 140)}`,
            back: `${q.options[q.answer_index]} — ${q.explanation}`,
            source: 'error',
          });
          nextSrs = upsertByKey(nextSrs, card).list;
          nextErrors = upsertByKey(
            nextErrors,
            {
              id: uid('err'),
              key,
              question_id: q.id,
              text: `[Holdout] ${q.topic}: ${q.stem.slice(0, 100)}`,
              topic: q.topic,
              track: (st.profile.track as Track) || '',
              bloom_level: q.bloom_level,
              root_cause: q.bloom_level === 1 ? 'foundation' : 'reasoning',
              origin: 'holdout',
              unsure: a.unsure,
              note: q.explanation,
              occurrences: 1,
              created_at: new Date().toISOString(),
              last_seen_at: new Date().toISOString(),
              srs_card_id: card.id,
              resolved: false,
            },
            (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: new Date().toISOString(), resolved: false }),
          ).list;
        }
      }
      return {
        ...st,
        data_collections: {
          ...st.data_collections,
          holdout_test_history: [run, ...st.data_collections.holdout_test_history].slice(0, 30),
          error_log_20_80: nextErrors,
          spaced_repetition_queue: nextSrs,
        },
      };
    });

    setLastResult({ score10: scored.actual10, l1: scored.level1_pct, l2: scored.level2_pct, l3: scored.level3_pct, answers });
    setTesting(false);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sổ Lỗi Sai 20/80 & Kiểm chứng Holdout 20%</h1>
          <p className="text-sm text-coal mt-1">
            Độ chính xác tạo giá trị: gom lỗi sai lặp lại, phân loại nguyên nhân gốc và đo năng lực thật trên tập <code>holdout_test</code> (20%) chưa từng luyện.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTesting((v) => !v);
            setHChoices({});
            setHUnsure({});
            setLastResult(null);
          }}
          className="btn-primary text-xs"
        >
          {testing ? 'Hủy bài Kiểm chứng Holdout' : `Làm bài Kiểm chứng độc lập Holdout (${holdoutPool.length} câu)`}
        </button>
      </header>

      {/* HOLDOUT 20% TEST RUNNER */}
      {testing && (
        <section className="border-2 border-cobalt p-5 space-y-4">
          <div className="callout">
            <strong>Tập Kiểm chứng độc lập (Holdout 20%):</strong> Toàn bộ {holdoutPool.length} câu dưới đây được tách riêng khỏi tập luyện 80% (cân bằng 2 câu Cấp 1 · 2 câu Cấp 2 · 2 câu Cấp 3) để đo năng lực thật, chống ảo giác học thuộc đề.
          </div>
          {holdoutPool.map((q, idx) => (
            <article key={q.id} className="border border-rule p-4 space-y-2.5">
              <div className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="font-bold">Câu {idx + 1}/{holdoutPool.length} · {q.subject} — {q.topic}</span>
                <span className="tag">{BLOOM_LABEL[q.bloom_level]} · holdout_test</span>
              </div>
              <p className="text-sm whitespace-pre-line font-medium">{q.stem}</p>
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => (
                  <label
                    key={oi}
                    className={`flex items-start gap-2 p-2 border text-sm cursor-pointer ${
                      hChoices[q.id] === oi ? 'border-cobalt bg-cobalt-soft font-semibold' : 'border-rule hover:border-ink'
                    }`}
                  >
                    <input type="radio" name={`ho_${q.id}`} checked={hChoices[q.id] === oi} onChange={() => setHChoices((p) => ({ ...p, [q.id]: oi }))} className="mt-1" />
                    <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> {opt}</span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-coal cursor-pointer">
                  <input type="checkbox" checked={Boolean(hUnsure[q.id])} onChange={(e) => setHUnsure((p) => ({ ...p, [q.id]: e.target.checked }))} />
                  Chưa chắc chắn
                </label>
                <div className="flex items-center gap-3">
                  <SourceBadge source={q.source_reference} />
                  <ReportErrorButton questionId={q.id} onReport={onReportError} />
                </div>
              </div>
            </article>
          ))}
          <button
            type="button"
            disabled={Object.keys(hChoices).length < holdoutPool.length}
            onClick={submitHoldout}
            className="btn-primary"
          >
            Nộp bài Kiểm chứng Holdout ({Object.keys(hChoices).length}/{holdoutPool.length})
          </button>
        </section>
      )}

      {/* LATEST HOLDOUT RESULT */}
      {lastResult && (
        <section className="callout-ok space-y-2">
          <div className="font-bold text-base">
            Kết quả Kiểm chứng Holdout 20%: {lastResult.score10}/10 (Cấp 1: {lastResult.l1}% · Cấp 2: {lastResult.l2}% · Cấp 3: {lastResult.l3}%)
          </div>
          <p className="text-xs">
            So với bài chẩn đoán ban đầu ({state.calibration.actual_score10}/10):{' '}
            <strong>
              {lastResult.score10 >= state.calibration.actual_score10
                ? `+${Math.round((lastResult.score10 - state.calibration.actual_score10) * 10) / 10} điểm`
                : `${Math.round((lastResult.score10 - state.calibration.actual_score10) * 10) / 10} điểm`}
            </strong>
            . Mọi câu sai/chưa chắc đã được gom vào Sổ Lỗi Sai bên dưới.
          </p>
        </section>
      )}

      {/* HOLDOUT HISTORY */}
      {state.data_collections.holdout_test_history.length > 0 && (
        <section className="border border-rule p-4 space-y-2">
          <h2 className="text-base font-bold">Lịch sử Kiểm chứng Holdout 20% ({state.data_collections.holdout_test_history.length} lần)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-rule">
              <thead>
                <tr className="bg-mist text-left">
                  <th className="border border-rule p-2">Ngày</th>
                  <th className="border border-rule p-2">Điểm thực (thang 10)</th>
                  <th className="border border-rule p-2">Cấp 1</th>
                  <th className="border border-rule p-2">Cấp 2</th>
                  <th className="border border-rule p-2">Cấp 3</th>
                </tr>
              </thead>
              <tbody>
                {state.data_collections.holdout_test_history.map((h) => (
                  <tr key={h.id}>
                    <td className="border border-rule p-2">{new Date(h.taken_at).toLocaleDateString('vi-VN')}</td>
                    <td className="border border-rule p-2 font-bold">{h.score10}</td>
                    <td className="border border-rule p-2">{h.level1_pct}%</td>
                    <td className="border border-rule p-2">{h.level2_pct}%</td>
                    <td className="border border-rule p-2">{h.level3_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TOP 20% PARETO RECURRING ERRORS + ROOT CAUSE SUMMARY */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="border border-rule p-4 space-y-2.5">
          <h2 className="text-base font-bold">Top 20% Nút thắt cổ chai (lặp lại nhiều nhất)</h2>
          <p className="text-xs text-coal">Nguyên tắc Pareto #5: Lặp lại đúng dạng sai 3–5 lần cho đến khi hết sai.</p>
          {topPareto.length === 0 ? (
            <p className="text-xs text-coal">Chưa có lỗi đang mở. Các câu sai từ Chẩn đoán, Phòng 4 bước và Holdout sẽ tự động hiện ở đây.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {topPareto.map((e) => (
                <li key={e.id} className="border-l-4 border-bad bg-bad-soft p-2.5">
                  <div className="font-bold text-ink">[{e.occurrences}×] {e.topic} — {ROOT_CAUSE_LABEL[e.root_cause]}</div>
                  <div className="text-coal mt-0.5">{e.text}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border border-rule p-4 space-y-2.5">
          <h2 className="text-base font-bold">Phân bố nguyên nhân gốc</h2>
          {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
            <div key={rc} className="flex items-center justify-between text-xs py-1 border-b border-rule last:border-0">
              <span>{ROOT_CAUSE_LABEL[rc]}</span>
              <span className="font-bold tabular-nums">{causeCounts[rc]} lượt</span>
            </div>
          ))}
        </div>
      </section>

      {/* MANUAL ADD ERROR (with de-duplication) */}
      <form onSubmit={addManualError} className="border border-rule p-4 space-y-3">
        <h2 className="text-base font-bold">Ghi thêm lỗi sai ngoài bài tập (tự chống trùng lặp)</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Chuyên đề / Dạng bài</label>
            <input value={newErrTopic} onChange={(e) => setNewErrTopic(e.target.value)} placeholder="VD: Bất phương trình logarit" className="input text-sm" />
          </div>
          <div>
            <label className="label text-xs">Nguyên nhân gốc</label>
            <select value={newErrCause} onChange={(e) => setNewErrCause(e.target.value as RootCause)} className="input text-sm">
              {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
                <option key={rc} value={rc}>{ROOT_CAUSE_LABEL[rc]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label text-xs">Cách sửa / Checklist phòng tránh</label>
            <input value={newErrNote} onChange={(e) => setNewErrNote(e.target.value)} placeholder="VD: Luôn đặt điều kiện biểu thức > 0 trước" className="input text-sm" />
          </div>
        </div>
        <div>
          <label className="label text-xs">Mô tả lỗi sai</label>
          <input value={newErrText} onChange={(e) => setNewErrText(e.target.value)} placeholder="Quên đổi chiều bất đẳng thức khi cơ số 0 < a < 1..." className="input text-sm" required />
        </div>
        <button type="submit" className="btn-secondary text-xs">Lưu vào Sổ Lỗi Sai & Lịch Ebbinghaus</button>
        {errMsg && <p className="text-xs font-semibold text-cobalt">{errMsg}</p>}
      </form>

      {/* FULL ERROR LOG LIST */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Danh sách Sổ Lỗi Sai ({visibleErrors.length})</h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button type="button" onClick={() => setFilterCause('all')} className={`px-2.5 py-1 border cursor-pointer ${filterCause === 'all' ? 'bg-ink text-paper border-ink' : 'border-rule'}`}>
              Tất cả
            </button>
            {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
              <button
                key={rc}
                type="button"
                onClick={() => setFilterCause(rc)}
                className={`px-2.5 py-1 border cursor-pointer ${filterCause === rc ? 'bg-ink text-paper border-ink' : 'border-rule'}`}
              >
                {ROOT_CAUSE_LABEL[rc]}
              </button>
            ))}
          </div>
        </div>

        {visibleErrors.length === 0 ? (
          <p className="text-sm text-coal">Không có mục nào trong bộ lọc này.</p>
        ) : (
          <div className="divide-y divide-rule border border-rule">
            {visibleErrors.map((e) => (
              <article key={e.id} className={`p-3.5 space-y-2 text-xs ${e.resolved ? 'bg-mist opacity-70' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-ink">{e.topic}</span>
                    <span className="tag font-semibold">Lặp {e.occurrences}×</span>
                    {e.unsure && <span className="tag border-warn text-warn bg-warn-soft">Chưa chắc chắn</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Phân loại nguyên nhân gốc"
                      value={e.root_cause}
                      onChange={(ev) =>
                        onUpdateState((st) => ({
                          ...st,
                          data_collections: {
                            ...st.data_collections,
                            error_log_20_80: st.data_collections.error_log_20_80.map((x) =>
                              x.id === e.id ? { ...x, root_cause: ev.target.value as RootCause } : x,
                            ),
                          },
                        }))
                      }
                      className="input text-xs min-h-[32px] py-1 w-auto"
                    >
                      {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
                        <option key={rc} value={rc}>{ROOT_CAUSE_LABEL[rc]}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((st) => ({
                          ...st,
                          data_collections: {
                            ...st.data_collections,
                            error_log_20_80: st.data_collections.error_log_20_80.map((x) =>
                              x.id === e.id ? { ...x, resolved: !x.resolved } : x,
                            ),
                          },
                        }))
                      }
                      className="btn-ghost text-xs min-h-[32px] px-2.5 py-1"
                    >
                      {e.resolved ? 'Mở lại' : 'Đã hết sai'}
                    </button>
                  </div>
                </div>
                <p className="text-ink">{e.text}</p>
                {e.note && <p className="text-coal"><strong>Ghi chú:</strong> {e.note}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
