// Tab 3 — Phòng Thực hành Đọc đề – Feynman – Chavruta (4-Step Locked-Answer Scaffolding + Pre-Test 80/20).
import React, { useMemo, useState } from 'react';
import { BLOOM_LABEL, QUESTION_TYPE_LABEL, type Question, type Track } from '../data/types';
import { getBalancedPretestSet } from '../data/questions';
import type { ContentReport, MindState } from '../state/schema';
import { askChavrutaAi } from '../engine/ai';
import { createCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { uid } from '../engine/time';
import { ReportErrorButton, SourceBadge } from '../components/Common';

export function Tab3Practice({
  state,
  practicePool,
  onUpdateState,
  onReportError,
}: {
  state: MindState;
  practicePool: Question[];
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  onReportError: (r: ContentReport) => void;
}) {
  const [subMode, setSubMode] = useState<'room4' | 'pretest' | 'custom'>('room4');
  const [levelFilter, setLevelFilter] = useState<0 | 1 | 2 | 3>(0);
  const [qIndex, setQIndex] = useState(0);

  // 4-Step Room State (Answers strictly LOCKED until Step 2 reasoning + answer committed)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [lockedGivens, setLockedGivens] = useState('');
  const [lockedTrap, setLockedTrap] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [chosenOpt, setChosenOpt] = useState<number | null>(null);
  const [unsure, setUnsure] = useState(false);
  const [feynmanText, setFeynmanText] = useState('');
  const [readAloudDone, setReadAloudDone] = useState(false);
  const [variantFront, setVariantFront] = useState('');
  const [variantBack, setVariantBack] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErr, setAiErr] = useState('');

  // Custom pasted problem state
  const [customStem, setCustomStem] = useState('');
  const [customTopic, setCustomTopic] = useState('');

  // Pre-Test 80/20 state
  const [preChoices, setPreChoices] = useState<Record<string, number>>({});
  const [preSubmitted, setPreSubmitted] = useState(false);
  const [pretestRound, setPretestRound] = useState(0);
  const [customSavedMsg, setCustomSavedMsg] = useState('');

  const filteredPool = useMemo(() => {
    const base = practicePool;
    return levelFilter === 0 ? base : base.filter((q) => q.bloom_level === levelFilter);
  }, [practicePool, levelFilter]);

  const currentQ = filteredPool[qIndex % Math.max(1, filteredPool.length)];

  const resetSteps = () => {
    setStep(1);
    setLockedGivens('');
    setLockedTrap('');
    setReasoning('');
    setChosenOpt(null);
    setUnsure(false);
    setFeynmanText('');
    setReadAloudDone(false);
    setVariantFront('');
    setVariantBack('');
    setSavedMsg('');
    setAiReply('');
    setAiErr('');
    setCustomSavedMsg('');
  };

  const nextQuestion = () => {
    setQIndex((i) => (i + 1) % Math.max(1, filteredPool.length));
    resetSteps();
  };

  const commitTrialAnswer = () => {
    if (subMode === 'room4' && currentQ) {
      if (chosenOpt === null || reasoning.trim().length < 8) return;
      const isCorrect = chosenOpt === currentQ.answer_index;
      onUpdateState((st) => {
        const nextHistory = [
          { id: uid('pa'), question_id: currentQ.id, correct: isCorrect, unsure, at: new Date().toISOString() },
          ...st.data_collections.practice_history,
        ].slice(0, 200);

        let nextErrors = st.data_collections.error_log_20_80;
        let nextSrs = st.data_collections.spaced_repetition_queue;

        if (!isCorrect || unsure) {
          const key = normalizeKey(currentQ.id + ' ' + currentQ.topic);
          const card = createCard({
            front: `[${currentQ.subject} · ${currentQ.topic}] ${currentQ.stem.slice(0, 140)}`,
            back: `${currentQ.options[currentQ.answer_index]} — ${currentQ.explanation}`,
            source: 'error',
          });
          const srsUp = upsertByKey(nextSrs, card);
          nextSrs = srsUp.list;
          const errUp = upsertByKey(
            nextErrors,
            {
              id: uid('err'),
              key,
              question_id: currentQ.id,
              text: `${currentQ.topic}: ${currentQ.stem.slice(0, 110)}`,
              topic: currentQ.topic,
              track: (st.profile.track as Track) || '',
              bloom_level: currentQ.bloom_level,
              root_cause: 'unclassified',
              origin: 'practice',
              unsure,
              note: `Suy luận của bạn: ${reasoning.trim()}`,
              occurrences: 1,
              created_at: new Date().toISOString(),
              last_seen_at: new Date().toISOString(),
              srs_card_id: card.id,
              resolved: false,
            },
            (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: new Date().toISOString(), resolved: false }),
          );
          nextErrors = errUp.list;
        }
        return {
          ...st,
          data_collections: {
            ...st.data_collections,
            practice_history: nextHistory,
            error_log_20_80: nextErrors,
            spaced_repetition_queue: nextSrs,
          },
        };
      });
      setStep(3);
    } else if (subMode === 'custom') {
      if (reasoning.trim().length < 8) return;
      setStep(3);
    }
  };

  const runAiChavruta = async () => {
    setAiErr('');
    setAiLoading(true);
    const problemText = subMode === 'custom' ? customStem : currentQ?.stem ?? '';
    const res = await askChavrutaAi({
      provider: state.settings.ai_provider,
      apiKey: state.settings.ai_api_key,
      problemText,
      learnerReasoning: reasoning,
      feynmanExplanation: feynmanText || '(Người học chưa nhập giải thích Feynman)',
    });
    setAiLoading(false);
    if (!res.ok) setAiErr(res.error);
    else setAiReply(res.reply);
  };

  const saveVariantToSrs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantFront.trim() || !variantBack.trim()) return;
    const card = createCard({ front: variantFront.trim(), back: variantBack.trim(), source: 'variant' });
    onUpdateState((st) => {
      const up = upsertByKey(st.data_collections.spaced_repetition_queue, card);
      return {
        ...st,
        data_collections: { ...st.data_collections, spaced_repetition_queue: up.list },
      };
    });
    setSavedMsg('Đã lưu câu biến thể vào kho Active Recall & lịch Ebbinghaus (mốc đầu sau 24 giờ).');
    setVariantFront('');
    setVariantBack('');
  };

  // Pre-Test 80/20: balanced 2 L1 + 2 L2 + 2 L3 strictly from practice pool, rotating by round
  const activeTrack: Track = (state.profile.track as Track) || 'THPT_TLH';
  const pretestItems = useMemo(() => getBalancedPretestSet(activeTrack, pretestRound), [activeTrack, pretestRound]);

  const submitPretest = () => {
    setPreSubmitted(true);
    onUpdateState((st) => {
      let nextErrors = st.data_collections.error_log_20_80;
      let nextSrs = st.data_collections.spaced_repetition_queue;
      for (const q of pretestItems) {
        if (preChoices[q.id] !== q.answer_index) {
          const key = normalizeKey(q.id + ' ' + q.topic);
          const card = createCard({
            front: `[Pre-Test · ${q.subject} · ${q.topic}] ${q.stem.slice(0, 140)}`,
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
              text: `[Pre-Test] ${q.topic}: ${q.stem.slice(0, 100)}`,
              topic: q.topic,
              track: (st.profile.track as Track) || '',
              bloom_level: q.bloom_level,
              root_cause: q.bloom_level === 1 ? 'foundation' : 'reasoning',
              origin: 'pretest',
              unsure: false,
              note: 'Phát hiện lỗ hổng qua Pre-Test 80/20 — cần học đúng chuyên đề này.',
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
          error_log_20_80: nextErrors,
          spaced_repetition_queue: nextSrs,
        },
      };
    });
  };

  const saveCustomError = () => {
    if (!customStem.trim()) return;
    const topic = customTopic.trim() || 'Đề tự dán';
    const key = normalizeKey(`${topic} ${customStem.slice(0, 120)}`);
    const card = createCard({
      front: `[Đề tự dán · ${topic}] ${customStem.trim().slice(0, 140)}`,
      back: `Suy luận/Lưu ý: ${reasoning.trim()} ${feynmanText.trim() ? `· Feynman: ${feynmanText.trim()}` : ''}`,
      source: 'error',
    });
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        spaced_repetition_queue: upsertByKey(st.data_collections.spaced_repetition_queue, card).list,
        error_log_20_80: upsertByKey(
          st.data_collections.error_log_20_80,
          {
            id: uid('err'),
            key,
            text: `[Tự dán] ${customStem.trim().slice(0, 120)}`,
            topic,
            track: (st.profile.track as Track) || '',
            root_cause: 'unclassified',
            origin: 'practice',
            unsure: true,
            note: `Khóa dữ kiện: ${lockedGivens.trim()} | Bẫy: ${lockedTrap.trim()} | Suy luận: ${reasoning.trim()}`,
            occurrences: 1,
            created_at: new Date().toISOString(),
            last_seen_at: new Date().toISOString(),
            srs_card_id: card.id,
            resolved: false,
          },
          (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: new Date().toISOString(), resolved: false }),
        ).list,
      },
    }));
    setCustomSavedMsg('Đã ghi đề tự dán vào Sổ Lỗi Sai 20/80 & lên lịch ôn Ebbinghaus (+24h).');
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Phòng Thực hành Đọc đề – Feynman – Chavruta</h1>
          <p className="text-sm text-coal mt-1">
            Đáp án luôn bị <strong>khóa mặc định</strong> — chỉ mở sau khi bạn khóa dữ kiện và nhập suy luận thử. Nguồn câu hỏi: tập <code>practice</code> (80%).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['room4', 'Phòng 4 bước (Kho đề 80%)'],
              ['custom', 'Tự dán đề của bạn'],
              ['pretest', 'Pre-Test 80/20 (Lọc lỗ hổng)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubMode(id);
                resetSteps();
              }}
              className={`px-3 py-2 text-xs font-semibold border cursor-pointer ${
                subMode === id ? 'bg-ink text-paper border-ink' : 'border-rule text-coal hover:border-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* PRE-TEST 80/20 MODE */}
      {subMode === 'pretest' && (
        <section className="space-y-4">
          <div className="callout">
            <strong>Chiến lược Pre-Test 80/20:</strong> Làm nhanh 6 câu trước khi đọc lý thuyết để lọc ra đúng 20% lỗ hổng cần học, bỏ qua phần bạn đã nắm chắc. Mọi câu sai tự động vào Sổ Lỗi Sai 20/80.
          </div>
          {pretestItems.map((q, i) => {
            const chosen = preChoices[q.id];
            const isCorrect = chosen === q.answer_index;
            return (
              <article key={q.id} className="border border-rule p-4 space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="font-bold">Câu {i + 1}/6 · {q.subject} — {q.topic}</span>
                  <span className="tag">{BLOOM_LABEL[q.bloom_level]}</span>
                </div>
                <p className="text-sm whitespace-pre-line">{q.stem}</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={`p-2 border text-xs flex items-start gap-2 cursor-pointer ${
                        preSubmitted
                          ? oi === q.answer_index
                            ? 'border-ok bg-ok-soft font-bold'
                            : chosen === oi
                            ? 'border-bad bg-bad-soft'
                            : 'border-rule'
                          : chosen === oi
                          ? 'border-cobalt bg-cobalt-soft font-semibold'
                          : 'border-rule hover:border-ink'
                      }`}
                    >
                      <input
                        type="radio"
                        disabled={preSubmitted}
                        name={`pre_${q.id}`}
                        checked={chosen === oi}
                        onChange={() => setPreChoices((p) => ({ ...p, [q.id]: oi }))}
                        className="mt-0.5"
                      />
                      <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> {opt}</span>
                    </label>
                  ))}
                </div>
                {preSubmitted && (
                  <div className={`text-xs p-2 border-l-4 ${isCorrect ? 'border-ok bg-ok-soft' : 'border-bad bg-bad-soft'}`}>
                    {isCorrect ? '✓ Đã nắm chắc — có thể bỏ qua phần lý thuyết này.' : `✗ Lỗ hổng 20% cần học kỹ chuyên đề "${q.topic}". ${q.explanation}`}
                  </div>
                )}
              </article>
            );
          })}
          <div className="flex flex-wrap gap-3">
            {!preSubmitted ? (
              <button type="button" onClick={submitPretest} className="btn-primary">Chấm Pre-Test & Lọc lỗ hổng 20%</button>
            ) : (
              <button type="button" onClick={() => { setPreChoices({}); setPreSubmitted(false); }} className="btn-secondary">Làm lại bộ đề này</button>
            )}
            <button
              type="button"
              onClick={() => { setPretestRound((r) => r + 1); setPreChoices({}); setPreSubmitted(false); }}
              className="btn-ghost text-xs"
            >
              Đổi bộ đề Pre-Test mới (bộ #{pretestRound + 2})
            </button>
          </div>
        </section>
      )}

      {/* 4-STEP PRACTICE ROOM (Built-in Pool or Custom Pasted Problem) */}
      {(subMode === 'room4' || subMode === 'custom') && (
        <section className="space-y-5">
          {subMode === 'room4' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {([0, 1, 2, 3] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => { setLevelFilter(lv); setQIndex(0); resetSteps(); }}
                    className={`px-2.5 py-1 border cursor-pointer ${
                      levelFilter === lv ? 'border-cobalt bg-cobalt-soft font-bold' : 'border-rule text-coal'
                    }`}
                  >
                    {lv === 0 ? 'Tất cả cấp Bloom' : `Cấp ${lv}`}
                  </button>
                ))}
              </div>
              <button type="button" onClick={nextQuestion} className="btn-ghost text-xs min-h-[36px] px-3">
                Đổi câu tiếp theo ({(qIndex % Math.max(1, filteredPool.length)) + 1}/{filteredPool.length})
              </button>
            </div>
          )}

          {/* Problem Statement */}
          {subMode === 'room4' && currentQ && (
            <article className="border-2 border-ink p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">{currentQ.id} · {currentQ.subject} — {currentQ.topic}</span>
                <div className="flex gap-1.5">
                  <span className="tag">{BLOOM_LABEL[currentQ.bloom_level]}</span>
                  <span className="tag">{QUESTION_TYPE_LABEL[currentQ.type]}</span>
                </div>
              </div>
              <p className="text-base whitespace-pre-line font-medium">{currentQ.stem}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rule">
                <SourceBadge source={currentQ.source_reference} />
                <ReportErrorButton questionId={currentQ.id} onReport={onReportError} />
              </div>
            </article>
          )}

          {subMode === 'custom' && (
            <div className="border border-rule p-4 space-y-3">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="label text-xs">Chuyên đề / Môn</label>
                  <input value={customTopic} onChange={(e) => setCustomTopic(e.target.value)} placeholder="VD: Phương trình mũ" className="input text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label text-xs">Dán đề bài của bạn (chỉ dùng cục bộ)</label>
                  <textarea rows={3} value={customStem} onChange={(e) => setCustomStem(e.target.value)} placeholder="Dán nguyên văn đề bài vào đây..." className="input text-sm" />
                </div>
              </div>
            </div>
          )}

          {/* 4-Step Stepper Indicator */}
          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              [1, 'Bước 1 · Khóa dữ kiện & Bẫy'],
              [2, 'Bước 2 · Socrates & Trả lời thử'],
              [3, 'Bước 3 · Feynman & Chavruta'],
              [4, 'Bước 4 · Tự sinh câu biến thể'],
            ].map(([n, lbl]) => (
              <li
                key={n as number}
                className={`p-2 border-t-4 ${
                  step === n ? 'border-cobalt bg-cobalt-soft font-bold text-ink' : step > (n as number) ? 'border-ok text-ok bg-ok-soft' : 'border-rule text-coal'
                }`}
              >
                {lbl}
              </li>
            ))}
          </ol>

          {/* STEP 1: Lock Givens & Trap Hint */}
          {step === 1 && (
            <div className="border border-rule p-5 space-y-4">
              <h2 className="text-base font-bold">Bước 1 — Khóa dữ kiện & Nhận diện bẫy đề (Đáp án đang khóa)</h2>
              {subMode === 'room4' && currentQ && (
                <div className="callout-warn text-xs">
                  <strong>Gợi ý tầng 1 (Khóa dữ kiện / Bẫy đề):</strong> {currentQ.trap_hint}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Yêu cầu cuối & Dữ kiện cốt lõi bạn gạch ra là gì?</label>
                  <textarea
                    rows={2}
                    value={lockedGivens}
                    onChange={(e) => setLockedGivens(e.target.value)}
                    placeholder="VD: Đề hỏi vận tốc lúc chạm đất, điều kiện g = 10 m/s², bỏ qua sức cản..."
                    className="input text-sm"
                  />
                </div>
                <div>
                  <label className="label text-xs">Điều kiện biên / Dữ kiện nhiễu / Bẫy cần tránh?</label>
                  <textarea
                    rows={2}
                    value={lockedTrap}
                    onChange={(e) => setLockedTrap(e.target.value)}
                    placeholder="VD: Khối lượng vật bị thừa; cần đổi đơn vị km/h sang m/s..."
                    className="input text-sm"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={lockedGivens.trim().length < 4 || (subMode === 'custom' && customStem.trim().length < 8)}
                onClick={() => setStep(2)}
                className="btn-primary"
              >
                Đã khóa dữ kiện → Sang Bước 2 (Truy vấn Socrates)
              </button>
              {subMode === 'custom' && customStem.trim().length < 8 && (
                <p className="text-xs text-warn font-medium">Hãy dán nội dung đề bài (tối thiểu 8 ký tự) ở phía trên trước khi mở Bước 2.</p>
              )}
            </div>
          )}

          {/* STEP 2: Socratic Questions + Mandatory Reasoning & Answer Trial */}
          {step === 2 && (
            <div className="border border-rule p-5 space-y-4">
              <h2 className="text-base font-bold">Bước 2 — Truy vấn Socrates & Bắt buộc trả lời thử</h2>
              <div className="callout text-xs space-y-1">
                <div className="font-bold">Câu hỏi ngược Socrates (hãy tự trả lời trước khi mở đáp án):</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {(subMode === 'room4' && currentQ
                    ? currentQ.socratic_questions
                    : ['Dữ kiện cốt lõi dẫn tới công thức hoặc nguyên lý gốc nào?', 'Nếu bỏ điều kiện biên đó thì kết quả thay đổi ra sao?']
                  ).map((sq, i) => (
                    <li key={i}>{sq}</li>
                  ))}
                </ul>
              </div>

              {subMode === 'room4' && currentQ && (
                <div className="space-y-2">
                  <span className="label text-xs">Chọn phương án trả lời thử của bạn:</span>
                  {currentQ.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={`flex items-start gap-2.5 p-2.5 border text-sm cursor-pointer ${
                        chosenOpt === oi ? 'border-cobalt bg-cobalt-soft font-semibold' : 'border-rule hover:border-ink'
                      }`}
                    >
                      <input type="radio" name="trial_opt" checked={chosenOpt === oi} onChange={() => setChosenOpt(oi)} className="mt-1" />
                      <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> {opt}</span>
                    </label>
                  ))}
                </div>
              )}

              <div>
                <label className="label text-xs">Nhập suy luận của bạn (tối thiểu 8 ký tự — bắt buộc trước khi mở khóa lời giải):</label>
                <textarea
                  rows={3}
                  value={reasoning}
                  onChange={(e) => setReasoning(e.target.value)}
                  placeholder="Trình bày ngắn bước suy luận hoặc lý do bạn chọn phương án đó..."
                  className="input text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-coal cursor-pointer">
                <input type="checkbox" checked={unsure} onChange={(e) => setUnsure(e.target.checked)} />
                Đánh dấu "Chưa chắc chắn" (tự động lưu vào Sổ Lỗi Sai 20/80 kể cả khi chọn đúng)
              </label>

              <div className="flex gap-2">
                <button type="button" onClick={() => setStep(1)} className="btn-ghost text-xs">Quay lại Bước 1</button>
                <button
                  type="button"
                  disabled={reasoning.trim().length < 8 || (subMode === 'room4' && chosenOpt === null)}
                  onClick={commitTrialAnswer}
                  className="btn-primary"
                >
                  Chốt suy luận & Mở khóa phân tích (Bước 3)
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Unlocked Explanation + Feynman + Chavruta */}
          {step === 3 && (
            <div className="border border-rule p-5 space-y-4">
              <h2 className="text-base font-bold">Bước 3 — Kiểm định Feynman & Phản biện Chavruta</h2>

              {subMode === 'room4' && currentQ && (
                <div className={chosenOpt === currentQ.answer_index ? 'callout-ok space-y-2' : 'callout-bad space-y-2'}>
                  <div className="font-bold">
                    {chosenOpt === currentQ.answer_index
                      ? `✓ Chính xác! Đáp án: ${['A', 'B', 'C', 'D'][currentQ.answer_index]}. ${currentQ.options[currentQ.answer_index]}`
                      : `✗ Chưa đúng (bạn chọn ${chosenOpt !== null ? ['A', 'B', 'C', 'D'][chosenOpt] : '—'}). Đáp án đúng: ${['A', 'B', 'C', 'D'][currentQ.answer_index]}. ${currentQ.options[currentQ.answer_index]}`}
                  </div>
                  <p className="text-sm">{currentQ.explanation}</p>
                  {(! (chosenOpt === currentQ.answer_index) || unsure) && (
                    <p className="text-xs font-semibold">→ Đã tự động ghi vào Sổ Lỗi Sai 20/80 & lên lịch ôn Ebbinghaus.</p>
                  )}
                </div>
              )}

              <div className="border-l-4 border-cobalt bg-cobalt-soft p-3 text-sm space-y-1">
                <div className="font-bold">Câu hỏi phản biện ngược (Chavruta):</div>
                <p>{subMode === 'room4' && currentQ ? currentQ.reverse_question : 'Nếu đổi một dữ kiện đầu vào hoặc bỏ một giả thiết của đề này, kết luận còn đúng không?'}</p>
              </div>

              <div>
                <label className="label text-xs">Kiểm định Feynman: Giải thích lại nguyên lý giải trong 2–3 câu đơn giản như nói cho trẻ 5 tuổi:</label>
                <textarea
                  rows={3}
                  value={feynmanText}
                  onChange={(e) => setFeynmanText(e.target.value)}
                  placeholder="Viết lại bằng lời của riêng bạn, không chép nguyên văn công thức..."
                  className="input text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer bg-mist p-2.5 border border-rule">
                <input type="checkbox" checked={readAloudDone} onChange={(e) => setReadAloudDone(e.target.checked)} />
                <span>Đã <strong>đọc to thành tiếng</strong> giải thích Feynman & đứng dậy / vận động nhẹ để bơm oxy lên não (Production effect + Chavruta).</span>
              </label>

              {/* Optional Personal AI Chavruta Critique */}
              <div className="border border-rule p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">Phản biện Chavruta nâng cao qua API AI cá nhân (tùy chọn)</span>
                  <button
                    type="button"
                    disabled={!state.settings.ai_enabled || aiLoading}
                    onClick={runAiChavruta}
                    className="btn-secondary min-h-[34px] px-3 py-1 text-xs"
                  >
                    {aiLoading ? 'Đang gửi đề ẩn danh...' : 'Hỏi phản biện AI'}
                  </button>
                </div>
                {!state.settings.ai_enabled && (
                  <p className="text-coal">Đang tắt (chạy 100% offline). Bạn có thể bật & nhập API Key Gemini/OpenAI trong nút "Cài đặt & Dữ liệu".</p>
                )}
                {aiErr && <p className="text-bad font-semibold">{aiErr}</p>}
                {aiReply && <div className="whitespace-pre-line bg-mist p-3 border border-rule text-ink">{aiReply}</div>}
              </div>

              {subMode === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button type="button" onClick={saveCustomError} className="btn-secondary text-xs min-h-[36px] px-3">
                    Ghi lỗi đề tự dán vào Sổ Lỗi Sai + Lịch Ebbinghaus
                  </button>
                  {customSavedMsg && <span className="text-xs font-semibold text-ok">{customSavedMsg}</span>}
                </div>
              )}

              <button type="button" onClick={() => setStep(4)} className="btn-primary">
                Sang Bước 4: Tự sinh câu hỏi biến thể → Lưu lịch Ebbinghaus
              </button>
            </div>
          )}

          {/* STEP 4: Self-Generate Variant Question */}
          {step === 4 && (
            <form onSubmit={saveVariantToSrs} className="border border-rule p-5 space-y-4">
              <h2 className="text-base font-bold">Bước 4 — Tự sinh câu hỏi biến thể & Nạp vào lịch Ebbinghaus</h2>
              <p className="text-xs text-coal">Tự chế lại 1 câu hỏi tương tự hoặc gài bẫy từ đề gốc. Câu hỏi bạn tự tạo sẽ được lưu thẳng vào hàng đợi Active Recall + Spaced Repetition (24h → 3d → 7d → 30d).</p>
              <div>
                <label className="label text-xs">Câu hỏi biến thể (Mặt trước thẻ)</label>
                <textarea
                  rows={2}
                  value={variantFront}
                  onChange={(e) => setVariantFront(e.target.value)}
                  placeholder="VD: Nếu đề đổi chiều bất đẳng thức hoặc thêm điều kiện x > 0 thì kết quả đổi thế nào?"
                  className="input text-sm"
                  required
                />
              </div>
              <div>
                <label className="label text-xs">Đáp án / Nguyên lý cốt lõi (Mặt sau thẻ)</label>
                <textarea
                  rows={2}
                  value={variantBack}
                  onChange={(e) => setVariantBack(e.target.value)}
                  placeholder="Tóm tắt cách giải & bẫy cần tránh..."
                  className="input text-sm"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="btn-primary">Lưu vào Active Recall & Ebbinghaus</button>
                <button type="button" onClick={nextQuestion} className="btn-secondary">Làm câu tiếp theo</button>
              </div>
              {savedMsg && <p className="text-xs font-semibold text-ok">{savedMsg}</p>}
            </form>
          )}
        </section>
      )}
    </div>
  );
}
