// Tab 5 — Sổ Lỗi Sai 20/80 & Kiểm chứng Holdout 20% (3-Pill KPI Strip + Prominent Holdout Card + Compact Table/Cards).
import React, { useMemo, useState } from 'react';
import { BLOOM_LABEL, type Question, type Track } from '../data/types';
import { ROOT_CAUSE_LABEL, type ContentReport, type DiagAnswer, type MindState, type RootCause } from '../state/schema';
import { scoreDiagnostic } from '../engine/calibration';
import { createCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { uid } from '../engine/time';
import { Accordion, Pagination, ReportErrorButton, SourceBadge } from '../components/Common';
import { MathText } from '../components/MathText';
import { IconErrors, IconShield, IconTarget } from '../components/Icons';

export function Tab5Errors({
  state,
  holdoutPool,
  onUpdateState,
  onReportError,
  section = 'all',
  embedded = false,
}: {
  state: MindState;
  holdoutPool: Question[];
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onReportError: (r: ContentReport) => void;
  section?: 'all' | 'errors' | 'holdout';
  embedded?: boolean;
}) {
  const showErrors = section === 'all' || section === 'errors';
  const showHoldout = section === 'all' || section === 'holdout';
  const [filterCause, setFilterCause] = useState<'all' | RootCause>('all');
  const [filterTrack, setFilterTrack] = useState<'all' | 'current'>('all');
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [errPage, setErrPage] = useState(1);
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

  const totalOccurrences = useMemo(
    () => Object.values(causeCounts).reduce((a, b) => a + b, 0),
    [causeCounts],
  );

  const topCauseEntry = useMemo(() => {
    const entries = (Object.keys(causeCounts) as RootCause[]).map((rc) => ({ rc, count: causeCounts[rc] }));
    entries.sort((a, b) => b.count - a.count);
    return entries[0];
  }, [causeCounts]);

  const latestHoldout = state.data_collections.holdout_test_history[0];

  const errorSubjectPills = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (s?: string) => {
      if (!s) return;
      const k = s.trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(s.trim());
    };
    for (const s of state.profile.selected_subjects ?? []) add(s);
    for (const e of errors) add(e.subject);
    return out;
  }, [state.profile.selected_subjects, errors]);

  const visibleErrors = useMemo(() => {
    const byTrack =
      filterTrack === 'all' || !state.profile.track
        ? errors
        : errors.filter((e) => !e.track || e.track === state.profile.track);
    const bySubject =
      filterSubject === 'all'
        ? byTrack
        : byTrack.filter((e) => {
            const fs = filterSubject.toLowerCase();
            if (e.subject) return e.subject.toLowerCase() === fs || fs.includes(e.subject.toLowerCase());
            return e.topic.toLowerCase().includes(fs) || e.text.toLowerCase().includes(fs);
          });
    return filterCause === 'all' ? bySubject : bySubject.filter((e) => e.root_cause === filterCause);
  }, [errors, filterCause, filterTrack, filterSubject, state.profile.track]);

  const errorSlice = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(visibleErrors.length / 10));
    const safePage = Math.min(errPage, maxPage);
    return { safePage, items: visibleErrors.slice((safePage - 1) * 10, safePage * 10) };
  }, [visibleErrors, errPage]);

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
              subject: q.subject,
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
    }, true);

    setLastResult({ score10: scored.actual10, l1: scored.level1_pct, l2: scored.level2_pct, l3: scored.level3_pct, answers });
    setTesting(false);
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <header>
          <h1 className="text-2xl font-bold text-heading tracking-tight">Sổ Lỗi Sai 20/80 & Kiểm chứng Holdout 20%</h1>
          <p className="text-sm text-muted mt-1">
            Gom lỗi lặp lại, truy nguyên nhân gốc và đo năng lực thật trên tập <code>holdout_test</code> chưa từng luyện.
          </p>
        </header>
      )}

      {/* 3-Pill Summary KPI Strip */}
      {section === 'all' && (
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-muted">Lỗi đang mở</div>
            <div className="text-2xl font-bold tabular-nums text-bad mt-0.5">{activeErrors.length}</div>
            <div className="text-[11px] text-muted">{totalOccurrences} lượt lặp</div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-bad-soft text-bad flex items-center justify-center shrink-0">
            <IconErrors className="w-5 h-5" />
          </span>
        </div>

        <div className="card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-muted">Nguyên nhân gốc hàng đầu</div>
            <div className="text-lg font-bold text-heading mt-0.5 truncate">
              {topCauseEntry && topCauseEntry.count > 0 ? ROOT_CAUSE_LABEL[topCauseEntry.rc] : 'Chưa có lỗi'}
            </div>
            <div className="text-[11px] text-muted">
              {topCauseEntry && topCauseEntry.count > 0 ? `${topCauseEntry.count} lượt` : 'Tiếp tục duy trì'}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-warn-soft text-warn flex items-center justify-center shrink-0">
            <IconTarget className="w-5 h-5" />
          </span>
        </div>

        <div className="card p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-muted">Holdout 20% gần nhất</div>
            <div className="text-2xl font-bold tabular-nums text-brand mt-0.5">
              {latestHoldout ? `${latestHoldout.score10}/10` : '—'}
            </div>
            <div className="text-[11px] text-muted">
              {latestHoldout ? `${state.data_collections.holdout_test_history.length} lần kiểm chứng` : 'Chưa kiểm chứng'}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <IconShield className="w-5 h-5" />
          </span>
        </div>
      </section>
      )}

      {showErrors && section === 'errors' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="card p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-muted">Lỗi đang mở</div>
              <div className="text-2xl font-bold tabular-nums text-bad mt-0.5">{activeErrors.length}</div>
              <div className="text-[11px] text-muted">{totalOccurrences} lượt lặp</div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-bad-soft text-bad flex items-center justify-center shrink-0">
              <IconErrors className="w-5 h-5" />
            </span>
          </div>
          <div className="card p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted">Nguyên nhân gốc hàng đầu</div>
              <div className="text-lg font-bold text-heading mt-0.5 truncate">
                {topCauseEntry && topCauseEntry.count > 0 ? ROOT_CAUSE_LABEL[topCauseEntry.rc] : 'Chưa có lỗi'}
              </div>
              <div className="text-[11px] text-muted">
                {topCauseEntry && topCauseEntry.count > 0 ? `${topCauseEntry.count} lượt` : 'Tiếp tục duy trì'}
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-warn-soft text-warn flex items-center justify-center shrink-0">
              <IconTarget className="w-5 h-5" />
            </span>
          </div>
        </section>
      )}

      {showHoldout && (
      <>
      {/* Prominent Holdout 20% Action Card */}
      <section className="card p-5 bg-brand-soft border-brand flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-heading">Kiểm chứng độc lập Holdout 20%</h2>
          <p className="text-xs text-body max-w-2xl">
            {holdoutPool.length} câu tách riêng hoàn toàn khỏi tập luyện 80% (cân bằng 3 cấp Bloom) để đo năng lực thật, chống ảo giác học thuộc đề.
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
          className="btn-primary text-xs shrink-0"
        >
          {testing ? 'Hủy bài Kiểm chứng Holdout' : `Làm bài Kiểm chứng độc lập Holdout (${holdoutPool.length} câu)`}
        </button>
      </section>

      {/* HOLDOUT 20% TEST RUNNER */}
      {testing && (
        <section className="card border-2 border-brand p-6 space-y-5">
          <div className="callout text-xs">
            <strong>Tập Kiểm chứng độc lập (Holdout 20%):</strong> Toàn bộ {holdoutPool.length} câu dưới đây được tách riêng khỏi tập luyện 80% (cân bằng 2 câu Cấp 1 · 2 câu Cấp 2 · 2 câu Cấp 3).
          </div>
          {holdoutPool.map((q, idx) => (
            <article key={q.id} className="paper-reading rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="font-bold text-heading">Câu {idx + 1}/{holdoutPool.length} · {q.subject} — {q.topic}</span>
                <span className="tag">{BLOOM_LABEL[q.bloom_level]} · holdout_test</span>
              </div>
              <p className="text-sm whitespace-pre-line font-medium text-heading leading-relaxed"><MathText text={q.stem} /></p>
              <div className="space-y-2">
                {q.options.map((opt, oi) => (
                  <label
                    key={oi}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                      hChoices[q.id] === oi
                        ? 'border-brand bg-brand-soft font-semibold text-heading'
                        : 'border-rule hover:border-brand text-heading'
                    }`}
                  >
                    <input type="radio" name={`ho_${q.id}`} checked={hChoices[q.id] === oi} onChange={() => setHChoices((p) => ({ ...p, [q.id]: oi }))} className="mt-1" />
                    <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> <MathText text={opt} /></span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-rule">
                <label className="flex items-center gap-2 text-xs text-body cursor-pointer">
                  <input type="checkbox" checked={Boolean(hUnsure[q.id])} onChange={(e) => setHUnsure((p) => ({ ...p, [q.id]: e.target.checked }))} />
                  Chưa chắc chắn
                </label>
                <div className="flex flex-wrap items-center gap-3">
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
        <section className="callout-ok space-y-1.5">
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
            . Mọi câu sai/chưa chắc đã được gom vào Sổ Lỗi Sai và lên lịch ôn +24h.
          </p>
        </section>
      )}
      </>
      )}

      {showErrors && (
      <>
      {/* 2-Column Bento: Pareto Top 20% & Root Cause Distribution */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-heading">Top 20% Nút thắt cổ chai</h2>
            <p className="text-xs text-muted mt-0.5">Lặp lại đúng dạng sai 3–5 lần cho đến khi hết sai.</p>
          </div>
          {topPareto.length === 0 ? (
            <p className="text-xs text-muted">Chưa có lỗi đang mở. Các câu sai sẽ tự động hiển thị tại đây.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {topPareto.map((e) => (
                <li key={e.id} className="rounded-xl border-l-4 border-l-bad bg-bad-soft p-3">
                  <div className="font-bold text-heading">[{e.occurrences}×] {e.topic} — {ROOT_CAUSE_LABEL[e.root_cause]}</div>
                  <div className="text-body mt-0.5 line-clamp-2"><MathText text={e.text} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-heading">Phân bố nguyên nhân gốc</h2>
          <div className="space-y-3">
            {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => {
              const count = causeCounts[rc];
              const pct = totalOccurrences > 0 ? Math.round((count / totalOccurrences) * 100) : 0;
              return (
                <div key={rc} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-heading">{ROOT_CAUSE_LABEL[rc]}</span>
                    <span className="font-bold tabular-nums text-body">{count} lượt</span>
                  </div>
                  <div className="h-2 rounded-full bg-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full ${rc === 'foundation' ? 'bg-bad' : rc === 'bias' ? 'bg-warn' : rc === 'reasoning' ? 'bg-brand' : 'bg-violet-ui'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Holdout History Table */}
      </>
      )}

      {showHoldout && state.data_collections.holdout_test_history.length > 0 && (
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-heading">Lịch sử Kiểm chứng Holdout 20% ({state.data_collections.holdout_test_history.length} lần)</h2>
          <div className="overflow-x-auto rounded-xl border border-rule">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-subtle text-left text-heading">
                  <th className="p-2.5 border-b border-rule">Ngày</th>
                  <th className="p-2.5 border-b border-rule">Điểm thực (thang 10)</th>
                  <th className="p-2.5 border-b border-rule">Cấp 1</th>
                  <th className="p-2.5 border-b border-rule">Cấp 2</th>
                  <th className="p-2.5 border-b border-rule">Cấp 3</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {state.data_collections.holdout_test_history.map((h) => (
                  <tr key={h.id} className="hover:bg-subtle">
                    <td className="p-2.5">{new Date(h.taken_at).toLocaleDateString('vi-VN')}</td>
                    <td className="p-2.5 font-bold text-brand tabular-nums">{h.score10}</td>
                    <td className="p-2.5 tabular-nums">{h.level1_pct}%</td>
                    <td className="p-2.5 tabular-nums">{h.level2_pct}%</td>
                    <td className="p-2.5 tabular-nums">{h.level3_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showHoldout && section === 'holdout' && state.data_collections.holdout_test_history.length === 0 && !testing && !lastResult && (
        <div className="card p-6 text-center text-sm text-muted">
          Bạn chưa thực hiện bài kiểm chứng Holdout 20% nào. Bấm nút màu chàm phía trên để đo năng lực thực chất trên tập đề mới hoàn toàn.
        </div>
      )}

      {showErrors && (
      <>
      {/* Collapsible Manual Add Error Form */}
      <Accordion title="Ghi thêm lỗi sai ngoài bài tập" subtitle="Tự động chống trùng lặp và thêm vào lịch ôn Ebbinghaus (+24h)">
        <form onSubmit={addManualError} className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="label text-xs">Chuyên đề / Dạng bài</label>
              <input value={newErrTopic} onChange={(e) => setNewErrTopic(e.target.value)} placeholder="VD: Bất phương trình logarit" className="input" />
            </div>
            <div>
              <label className="label text-xs">Nguyên nhân gốc</label>
              <select value={newErrCause} onChange={(e) => setNewErrCause(e.target.value as RootCause)} className="input">
                {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
                  <option key={rc} value={rc}>{ROOT_CAUSE_LABEL[rc]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label text-xs">Cách sửa / Checklist phòng tránh</label>
              <input value={newErrNote} onChange={(e) => setNewErrNote(e.target.value)} placeholder="VD: Đặt điều kiện biểu thức > 0 trước" className="input" />
            </div>
          </div>
          <div>
            <label className="label text-xs">Mô tả lỗi sai</label>
            <input value={newErrText} onChange={(e) => setNewErrText(e.target.value)} placeholder="Quên đổi chiều bất đẳng thức khi cơ số 0 < a < 1..." className="input" required />
          </div>
          <button type="submit" className="btn-primary text-xs">Lưu vào Sổ Lỗi Sai & Lịch Ebbinghaus</button>
          {errMsg && <p className="text-xs font-semibold text-brand">{errMsg}</p>}
        </form>
      </Accordion>

      {/* Filterable Compact Error List */}
      <section className="space-y-3">
        {/* Horizontal Subject Filter Pill Bar */}
        {errorSubjectPills.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs" role="group" aria-label="Lọc lỗi theo môn học">
            <button
              type="button"
              aria-pressed={filterSubject === 'all'}
              onClick={() => { setFilterSubject('all'); setErrPage(1); }}
              className={`px-3 py-1 rounded-full border font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                filterSubject === 'all' ? 'border-brand bg-brand text-white' : 'border-rule bg-card text-body hover:text-heading'
              }`}
            >
              Tất cả môn đã chọn
            </button>
            {errorSubjectPills.map((subj) => {
              const active = filterSubject.toLowerCase() === subj.toLowerCase();
              return (
                <button
                  key={subj}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setFilterSubject(subj); setErrPage(1); }}
                  className={`px-3 py-1 rounded-full border font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'border-brand bg-brand-soft text-brand' : 'border-rule bg-card text-body hover:border-brand hover:text-heading'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-heading">Danh sách Sổ Lỗi Sai ({visibleErrors.length})</h2>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {state.profile.track && (
              <div className="inline-flex rounded-full border border-rule bg-subtle p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => { setFilterTrack('all'); setErrPage(1); }}
                  className={`px-2.5 py-0.5 rounded-full font-semibold cursor-pointer ${filterTrack === 'all' ? 'bg-card text-heading shadow-card' : 'text-muted'}`}
                >
                  Mọi nhánh
                </button>
                <button
                  type="button"
                  onClick={() => { setFilterTrack('current'); setErrPage(1); }}
                  className={`px-2.5 py-0.5 rounded-full font-semibold cursor-pointer ${filterTrack === 'current' ? 'bg-card text-brand shadow-card' : 'text-muted'}`}
                >
                  Nhánh hiện tại
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => { setFilterCause('all'); setErrPage(1); }}
              className={`px-3 py-1 rounded-full border font-semibold cursor-pointer ${
                filterCause === 'all' ? 'bg-brand text-white border-brand' : 'bg-card border-rule text-body hover:text-heading'
              }`}
            >
              Tất cả
            </button>
            {(Object.keys(ROOT_CAUSE_LABEL) as RootCause[]).map((rc) => (
              <button
                key={rc}
                type="button"
                onClick={() => { setFilterCause(rc); setErrPage(1); }}
                className={`px-3 py-1 rounded-full border font-semibold cursor-pointer ${
                  filterCause === rc ? 'bg-brand text-white border-brand' : 'bg-card border-rule text-body hover:text-heading'
                }`}
              >
                {ROOT_CAUSE_LABEL[rc]}
              </button>
            ))}
          </div>
        </div>

        {visibleErrors.length === 0 ? (
          <div className="card p-6 text-center text-sm text-muted">Không có mục nào trong bộ lọc này.</div>
        ) : (
          <div className="space-y-2.5">
            {errorSlice.items.map((e) => (
              <article key={e.id} className={`card p-4 space-y-2 text-xs ${e.resolved ? 'opacity-65 bg-subtle' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-heading">{e.topic}</span>
                    <span className="px-2 py-0.5 rounded-full bg-bad-soft text-bad font-semibold">Lặp {e.occurrences}×</span>
                    {e.unsure && <span className="px-2 py-0.5 rounded-full bg-warn-soft text-warn font-semibold">Chưa chắc chắn</span>}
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
                      className="input text-xs min-h-[34px] py-1 w-auto"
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
                      className="btn-ghost text-xs min-h-[34px] px-3 py-1"
                    >
                      {e.resolved ? 'Mở lại' : 'Đã hết sai'}
                    </button>
                  </div>
                </div>
                <p className="text-heading"><MathText text={e.text} /></p>
                {e.note && <p className="text-muted"><strong>Ghi chú:</strong> <MathText text={e.note} /></p>}
              </article>
            ))}
            <Pagination page={errorSlice.safePage} totalItems={visibleErrors.length} pageSize={10} onPageChange={setErrPage} />
          </div>
        )}
      </section>
      </>
      )}
    </div>
  );
}
