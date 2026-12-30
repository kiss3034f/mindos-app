// Timed Mini-Mock Exam Mode ("Kiểm tra áp lực thật"):
// Countdown timer, locked hints/Socratic chat/answer reveals, objective auto-grading,
// Calibration Gap recalculation (Self Prediction - Actual Score), and 1-click push to Error Log 20/80 + SRS.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_QUESTIONS } from '../data/questions';
import { BLOOM_LABEL, type Question, type Track } from '../data/types';
import { questionMatchesSubject } from '../engine/subjects';
import { classifyGap } from '../engine/calibration';
import { createCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { uid } from '../engine/time';
import type { MindState, MockExamRun } from '../state/schema';
import { MathText } from './MathText';
import { IconCheck, IconClock, IconLock, IconShield } from './Icons';

const TIME_OPTIONS = [10, 15, 20] as const;
const COUNT_OPTIONS = [5, 10] as const;

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildMockQuestions(selectedSubjects: string[], count: number, track: Track): Question[] {
  const practicePool = ALL_QUESTIONS.filter((q) => q.dataset_split === 'practice');
  const pool =
    selectedSubjects.length > 0
      ? practicePool.filter((q) => selectedSubjects.some((s) => questionMatchesSubject(q, s)))
      : practicePool.filter((q) => (track === 'IELTS' ? q.id.startsWith('IELTS') : track === 'SKILL' ? q.id.startsWith('SKILL') : q.id.startsWith('THPT')));

  const effectivePool = pool.length > 0 ? pool : practicePool;
  // Balanced shuffle across Bloom levels so mock exams feel realistic
  const buckets: Question[][] = [1, 2, 3].map((lvl) =>
    [...effectivePool.filter((q) => q.bloom_level === lvl)].sort(() => Math.random() - 0.5),
  );
  const picked: Question[] = [];
  let added = true;
  while (picked.length < count && added) {
    added = false;
    for (const bucket of buckets) {
      if (picked.length >= count) break;
      const item = bucket.shift();
      if (item) {
        picked.push(item);
        added = true;
      }
    }
  }
  return picked;
}

export function MiniMockExam({
  state,
  onUpdateState,
  onExamActiveChange,
  onNotify,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onExamActiveChange?: (active: boolean) => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const availableSubjects = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (s: string) => {
      const k = s.trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(s.trim());
    };
    for (const s of state.profile.selected_subjects ?? []) add(s);
    for (const q of ALL_QUESTIONS) {
      if (q.dataset_split === 'practice') add(q.subject);
    }
    return out;
  }, [state.profile.selected_subjects]);

  const initialSubjects = useMemo(() => {
    const fromProfile = (state.profile.selected_subjects ?? []).filter((s) =>
      ALL_QUESTIONS.some((q) => q.dataset_split === 'practice' && questionMatchesSubject(q, s)),
    );
    return fromProfile.length > 0 ? fromProfile : availableSubjects.slice(0, 2);
  }, [state.profile.selected_subjects, availableSubjects]);

  const [phase, setPhase] = useState<'setup' | 'active' | 'result'>('setup');
  const [chosenSubjects, setChosenSubjects] = useState<string[]>(initialSubjects);
  const [questionCount, setQuestionCount] = useState<5 | 10>(5);
  const [durationMin, setDurationMin] = useState<10 | 15 | 20>(10);
  const [predictedScore10, setPredictedScore10] = useState<number>(7);

  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [lastRun, setLastRun] = useState<MockExamRun | null>(null);
  const [pushedToErrors, setPushedToErrors] = useState(false);

  const submittedRef = useRef(false);

  // Inform parent App so Socratic Chatbox is strictly locked during active mock exams
  useEffect(() => {
    onExamActiveChange?.(phase === 'active');
    return () => {
      onExamActiveChange?.(false);
    };
  }, [phase, onExamActiveChange]);

  const finalizeExam = (timedOut = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const total = Math.max(1, examQuestions.length);
    const correctCount = examQuestions.reduce(
      (acc, q) => acc + (answers[q.id] === q.answer_index ? 1 : 0),
      0,
    );
    const wrongIds = examQuestions
      .filter((q) => answers[q.id] !== q.answer_index)
      .map((q) => q.id);

    const actualScore10 = Math.round((correctCount / total) * 100) / 10;
    const calibrationGap = Math.round((predictedScore10 - actualScore10) * 10) / 10;
    const elapsedSec = Math.min(
      durationMin * 60,
      Math.max(1, Math.round((Date.now() - startedAtMs) / 1000)),
    );

    const run: MockExamRun = {
      id: uid('mock'),
      taken_at: new Date().toISOString(),
      subjects: chosenSubjects.length > 0 ? chosenSubjects : ['Tổng hợp'],
      question_count: examQuestions.length,
      duration_min: durationMin,
      elapsed_sec: elapsedSec,
      predicted_score10: predictedScore10,
      actual_score10: actualScore10,
      calibration_gap: calibrationGap,
      correct_count: correctCount,
      wrong_question_ids: wrongIds,
    };

    onUpdateState((prev) => ({
      ...prev,
      calibration: {
        ...prev.calibration,
        self_score10: predictedScore10,
        actual_score10: actualScore10,
        calibration_gap: calibrationGap,
      },
      data_collections: {
        ...prev.data_collections,
        mock_exam_history: [run, ...(prev.data_collections.mock_exam_history ?? [])].slice(0, 30),
      },
    }), true);

    setLastRun(run);
    setPushedToErrors(false);
    setPhase('result');
    onNotify?.(
      timedOut
        ? `Hết giờ! Đã tự động nộp bài (${actualScore10}/10).`
        : `Đã nộp bài kiểm tra áp lực thật (${actualScore10}/10).`,
      timedOut ? 'warn' : 'ok',
    );
  };

  // Countdown timer tick
  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          window.setTimeout(() => finalizeExam(true), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const toggleSubject = (subj: string) => {
    setChosenSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj],
    );
  };

  const handleStart = () => {
    const qs = buildMockQuestions(chosenSubjects, questionCount, (state.profile.track as Track) || 'THPT_TLH');
    if (qs.length === 0) {
      onNotify?.('Chưa có câu hỏi phù hợp trong kho đề cho môn đã chọn.', 'warn');
      return;
    }
    submittedRef.current = false;
    setExamQuestions(qs);
    setCurrentIdx(0);
    setAnswers({});
    setRemainingSec(durationMin * 60);
    setStartedAtMs(Date.now());
    setLastRun(null);
    setPushedToErrors(false);
    setPhase('active');
  };

  const handlePushWrongToErrors = () => {
    if (!lastRun || pushedToErrors) return;
    const wrongSet = new Set(lastRun.wrong_question_ids);
    const wrongQuestions = examQuestions.filter((q) => wrongSet.has(q.id));
    if (wrongQuestions.length === 0) return;

    onUpdateState((prev) => {
      let nextErrors = prev.data_collections.error_log_20_80;
      let nextSrs = prev.data_collections.spaced_repetition_queue;
      const now = new Date().toISOString();

      for (const q of wrongQuestions) {
        const key = normalizeKey(`${q.id} ${q.topic}`);
        const card = createCard({
          front: `[Kiểm tra áp lực · ${q.subject} · ${q.topic}] ${q.stem.slice(0, 140)}`,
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
            text: `[Áp lực thật] ${q.topic}: ${q.stem.slice(0, 110)}`,
            topic: q.topic,
            track: (prev.profile.track as Track) || '',
            bloom_level: q.bloom_level,
            root_cause: q.bloom_level === 1 ? 'foundation' : 'reasoning',
            origin: 'practice',
            unsure: true,
            note: q.explanation,
            occurrences: 1,
            created_at: now,
            last_seen_at: now,
            srs_card_id: card.id,
            resolved: false,
          },
          (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: now, resolved: false }),
        ).list;
      }

      return {
        ...prev,
        data_collections: {
          ...prev.data_collections,
          error_log_20_80: nextErrors,
          spaced_repetition_queue: nextSrs,
        },
      };
    }, true);

    setPushedToErrors(true);
    onNotify?.(`Đã đẩy ${wrongQuestions.length} câu sai vào Sổ Lỗi Sai 20/80 & lịch ôn Ebbinghaus (+24h).`, 'ok');
  };

  const mockHistory = state.data_collections.mock_exam_history ?? [];
  const currentQ = examQuestions[currentIdx];
  const answeredCount = Object.keys(answers).length;

  // ── PHASE A: SETUP ────────────────────────────────────────────────────────
  if (phase === 'setup') {
    return (
      <div className="space-y-6">
        <section className="card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-heading flex items-center gap-2">
                <IconClock className="w-5 h-5 text-brand" />
                Kiểm tra áp lực thật (Mini-Mock Exam)
              </h2>
              <p className="text-xs text-muted">
                Mô phỏng đúng áp lực phòng thi: có đồng hồ đếm ngược, khóa toàn bộ gợi ý, đáp án và Trợ lý Socratic cho đến khi nộp bài.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-bad-soft text-bad text-xs font-semibold">
              <IconLock className="w-3.5 h-3.5" />
              Khóa gợi ý & AI khi thi
            </span>
          </div>

          <div className="space-y-2">
            <div className="label text-xs">1. Chọn môn / kỹ năng muốn kiểm tra (để trống = tổng hợp)</div>
            <div className="flex flex-wrap gap-2">
              {availableSubjects.map((subj) => {
                const active = chosenSubjects.includes(subj);
                return (
                  <button
                    key={subj}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSubject(subj)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-rule bg-subtle text-body hover:border-brand hover:text-heading'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <div className="label text-xs">2. Số lượng câu hỏi</div>
              <div className="grid grid-cols-2 gap-2">
                {COUNT_OPTIONS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    aria-pressed={questionCount === cnt}
                    onClick={() => setQuestionCount(cnt)}
                    className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      questionCount === cnt
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-rule bg-subtle text-body hover:text-heading'
                    }`}
                  >
                    {cnt} câu
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="label text-xs">3. Thời gian làm bài</div>
              <div className="grid grid-cols-3 gap-2">
                {TIME_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={durationMin === mins}
                    onClick={() => setDurationMin(mins)}
                    className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      durationMin === mins
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-rule bg-subtle text-body hover:text-heading'
                    }`}
                  >
                    {mins}p
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="mock-predict-score" className="label text-xs">
                4. Tự dự đoán điểm của bạn: <strong className="text-brand tabular-nums">{predictedScore10}/10</strong>
              </label>
              <input
                id="mock-predict-score"
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={predictedScore10}
                onChange={(e) => setPredictedScore10(Number(e.target.value))}
                className="w-full accent-indigo-600 mt-2"
              />
              <div className="flex justify-between text-[10px] text-muted tabular-nums">
                <span>0</span>
                <span>5</span>
                <span>10</span>
              </div>
            </div>
          </div>

          <div className="callout-warn text-xs">
            <strong>Luật phòng thi:</strong> Khi bấm bắt đầu, đồng hồ sẽ đếm ngược ngay; toàn bộ gợi ý bẫy, câu hỏi ngược, đáp án và <strong>Trợ lý Socratic</strong> sẽ tạm khóa cho tới lúc bạn nộp bài hoặc hết giờ.
          </div>

          <button type="button" onClick={handleStart} className="btn-hero px-6 min-h-[46px] text-sm">
            Bắt đầu kiểm tra áp lực thật ({questionCount} câu · {durationMin} phút)
          </button>
        </section>

        {mockHistory.length > 0 && (
          <section className="card p-5 space-y-3">
            <h3 className="text-sm font-bold text-heading">Lịch sử Kiểm tra áp lực thật ({mockHistory.length} lần)</h3>
            <div className="overflow-x-auto rounded-xl border border-rule">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-subtle text-left text-heading">
                    <th className="p-2.5 border-b border-rule">Ngày</th>
                    <th className="p-2.5 border-b border-rule">Số câu</th>
                    <th className="p-2.5 border-b border-rule">Dự đoán</th>
                    <th className="p-2.5 border-b border-rule">Điểm thật</th>
                    <th className="p-2.5 border-b border-rule">Độ lệch tự tin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {mockHistory.slice(0, 5).map((h) => (
                    <tr key={h.id}>
                      <td className="p-2.5">{new Date(h.taken_at).toLocaleDateString('vi-VN')}</td>
                      <td className="p-2.5 tabular-nums">{h.correct_count}/{h.question_count}</td>
                      <td className="p-2.5 tabular-nums">{h.predicted_score10}</td>
                      <td className="p-2.5 font-bold text-brand tabular-nums">{h.actual_score10}</td>
                      <td className="p-2.5 font-semibold tabular-nums">
                        {h.calibration_gap > 0 ? `+${h.calibration_gap}` : h.calibration_gap}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  // ── PHASE B: ACTIVE TIMED EXAM ────────────────────────────────────────────
  if (phase === 'active' && currentQ) {
    const lowTime = remainingSec <= 120;
    return (
      <div className="space-y-5">
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3 border-2 border-brand">
          <div className="flex flex-wrap items-center gap-3">
            <span
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold tabular-nums ${
                lowTime ? 'bg-bad-soft text-bad' : 'bg-brand-soft text-brand'
              }`}
            >
              <IconClock className="w-4 h-4" />
              {formatMMSS(remainingSec)}
            </span>
            <span className="text-xs font-semibold text-heading">
              Đã làm: <span className="tabular-nums">{answeredCount}/{examQuestions.length}</span> câu
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-subtle border border-rule text-[11px] font-semibold text-muted">
              <IconLock className="w-3 h-3" />
              Đang khóa gợi ý & Trợ lý AI
            </span>
            <button type="button" onClick={() => finalizeExam(false)} className="btn-primary text-xs min-h-[36px] px-4">
              Nộp bài ngay
            </button>
          </div>
        </div>

        {/* Question Navigator Strip 1..N */}
        <div className="card p-3 flex flex-wrap gap-1.5" role="group" aria-label="Điều hướng câu hỏi">
          {examQuestions.map((q, idx) => {
            const isCurr = idx === currentIdx;
            const isAns = answers[q.id] !== undefined;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`w-9 h-9 rounded-lg text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
                  isCurr
                    ? 'bg-brand text-white border-brand shadow-sm'
                    : isAns
                    ? 'bg-ok-soft text-ok border-ok/40'
                    : 'bg-subtle text-body border-rule hover:border-brand'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Pure-white Paper Exam Card (NO hints, NO answer reveals) */}
        <article className="paper-reading rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-heading">
              Câu {currentIdx + 1}/{examQuestions.length} · {currentQ.subject} — {currentQ.topic}
            </span>
            <span className="tag">{BLOOM_LABEL[currentQ.bloom_level]}</span>
          </div>
          <p className="text-base whitespace-pre-line font-medium text-heading leading-relaxed max-w-[75ch]">
            <MathText text={currentQ.stem} />
          </p>
          <div className="space-y-2.5 pt-2">
            {currentQ.options.map((opt, oi) => {
              const selected = answers[currentQ.id] === oi;
              return (
                <label
                  key={oi}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                    selected
                      ? 'border-brand bg-brand-soft font-semibold text-heading'
                      : 'border-rule bg-subtle hover:border-brand text-heading'
                  }`}
                >
                  <input
                    type="radio"
                    name={`mock_${currentQ.id}`}
                    checked={selected}
                    onChange={() => setAnswers((p) => ({ ...p, [currentQ.id]: oi }))}
                    className="mt-1"
                  />
                  <span>
                    <strong>{['A', 'B', 'C', 'D'][oi]}.</strong> <MathText text={opt} />
                  </span>
                </label>
              );
            })}
          </div>
        </article>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="btn-secondary text-xs disabled:opacity-50"
          >
            ← Câu trước
          </button>
          {currentIdx < examQuestions.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.min(examQuestions.length - 1, i + 1))}
              className="btn-primary text-xs"
            >
              Câu tiếp theo →
            </button>
          ) : (
            <button type="button" onClick={() => finalizeExam(false)} className="btn-hero text-xs px-5">
              Nộp bài & Xem điểm ({answeredCount}/{examQuestions.length})
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── PHASE C: RESULTS & CALIBRATION ────────────────────────────────────────
  if (!lastRun) return null;
  const gapClass = classifyGap(lastRun.calibration_gap);
  const wrongCount = lastRun.wrong_question_ids.length;

  return (
    <div className="space-y-5">
      <section className="card p-6 space-y-4 border-l-4 border-l-brand">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-heading flex items-center gap-2">
              <IconShield className="w-5 h-5 text-brand" />
              Kết quả Kiểm tra áp lực thật
            </h2>
            <p className="text-xs text-muted">
              Đúng <strong className="text-heading">{lastRun.correct_count}/{lastRun.question_count}</strong> câu · Thời gian làm bài:{' '}
              <strong className="text-heading tabular-nums">{formatMMSS(lastRun.elapsed_sec)}</strong> / {lastRun.duration_min}:00
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-brand tabular-nums">{lastRun.actual_score10}/10</div>
            <div className="text-xs text-muted">Dự đoán trước khi thi: {lastRun.predicted_score10}/10</div>
          </div>
        </div>

        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            gapClass === 'DUNNING_KRUGER'
              ? 'border-bad bg-bad-soft text-bad'
              : gapClass === 'ANCHOR_LOW'
              ? 'border-warn bg-warn-soft text-warn'
              : 'border-ok bg-ok-soft text-ok'
          }`}
        >
          Độ lệch tự tin (Calibration Gap = Tự dự đoán − Điểm thật):{' '}
          <strong className="tabular-nums">
            {lastRun.calibration_gap > 0 ? `+${lastRun.calibration_gap}` : lastRun.calibration_gap}
          </strong>{' '}
          —{' '}
          {gapClass === 'DUNNING_KRUGER'
            ? 'Đang tự tin cao hơn năng lực thực khi gặp áp lực thời gian. Cần luyện thêm câu sai!'
            : gapClass === 'ANCHOR_LOW'
            ? 'Năng lực thực tốt hơn bạn tự nghĩ — hãy giữ vững sự bình tĩnh.'
            : 'Khớp thực tế: bạn ước lượng rất sát khả năng làm bài của mình.'}
        </div>

        <div className="flex flex-wrap gap-2.5">
          {wrongCount > 0 && (
            <button
              type="button"
              disabled={pushedToErrors}
              onClick={handlePushWrongToErrors}
              className={`text-xs ${pushedToErrors ? 'btn-secondary text-ok border-ok' : 'btn-primary'}`}
            >
              {pushedToErrors ? (
                <>
                  <IconCheck className="w-4 h-4" />
                  Đã đẩy {wrongCount} câu sai vào Sổ Lỗi Sai & Ebbinghaus
                </>
              ) : (
                `Đẩy ${wrongCount} câu sai vào Sổ Lỗi Sai 20/80`
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPhase('setup');
              setLastRun(null);
            }}
            className="btn-secondary text-xs"
          >
            Làm bài kiểm tra mới
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-heading">Xem lại chi tiết từng câu</h3>
        {examQuestions.map((q, idx) => {
          const chosen = answers[q.id];
          const isCorrect = chosen === q.answer_index;
          return (
            <article
              key={q.id}
              className={`card p-4 space-y-2 border-l-4 text-xs ${
                isCorrect ? 'border-l-ok' : 'border-l-bad'
              }`}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-bold text-heading">
                  Câu {idx + 1} · {q.subject} — {q.topic}
                </span>
                <span className={`font-bold ${isCorrect ? 'text-ok' : 'text-bad'}`}>
                  {isCorrect ? '✓ Đúng' : chosen === undefined ? '✗ Bỏ trống' : '✗ Sai'}
                </span>
              </div>
              <p className="text-sm text-heading">
                <MathText text={q.stem} />
              </p>
              <div className="text-heading">
                <strong>Đáp án đúng:</strong> {['A', 'B', 'C', 'D'][q.answer_index]}.{' '}
                <MathText text={q.options[q.answer_index]} />
              </div>
              <p className="text-body leading-relaxed">
                <MathText text={q.explanation} />
              </p>
            </article>
          );
        })}
      </section>
    </div>
  );
}
