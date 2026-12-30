// Tab 3 — Phòng Thực hành Đọc đề – Feynman – Chavruta (Focused 1-Step-at-a-Time + Pure-White Reading Paper).
import React, { useEffect, useMemo, useState } from 'react';
import {
  extractTextFromImageByok,
  isByokActive,
  loadByokConfig,
  type ActiveQuestionContext,
} from '../services/byokChatService';
import { compressImageFile, extractImageFromClipboard, type CompressedImage } from '../services/imageUtils';
import { BLOOM_LABEL, QUESTION_TYPE_LABEL, type Question, type Track } from '../data/types';
import { getBalancedPretestSet } from '../data/questions';
import { questionMatchesSubject } from '../engine/subjects';
import type { ContentReport, MindState } from '../state/schema';
import { askChavrutaAi } from '../engine/ai';
import { createCard } from '../engine/srs';
import { normalizeKey, upsertByKey } from '../engine/validate';
import { uid } from '../engine/time';
import { Accordion, Pagination, ReportErrorButton, SegmentedTabs, SourceBadge } from '../components/Common';
import { MathText } from '../components/MathText';
import { IconCheck, IconImage, IconLock, IconSparkles, IconUnlock, IconX } from '../components/Icons';

const MODE_ITEMS = [
  { id: 'room4', label: 'Phòng 4 bước (Kho đề 80%)' },
  { id: 'custom', label: 'Tự dán đề của bạn' },
  { id: 'pretest', label: 'Pre-Test 80/20 (Lọc lỗ hổng)' },
] as const;

const BLOOM_BADGE: Record<1 | 2 | 3, string> = {
  1: 'bg-ok-soft text-ok',
  2: 'bg-brand-soft text-brand',
  3: 'bg-violet-ui-soft text-violet-ui',
};

export function Tab3Practice({
  state,
  practicePool,
  onUpdateState,
  onReportError,
  onActiveQuestionChange,
  onOpenSources,
  initialSubMode,
  launchNonce = 0,
  prefillCustom,
  embedded = false,
}: {
  state: MindState;
  practicePool: Question[];
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onReportError: (r: ContentReport) => void;
  onActiveQuestionChange?: (ctx: ActiveQuestionContext | null) => void;
  onOpenSources?: () => void;
  initialSubMode?: 'room4' | 'pretest' | 'custom';
  launchNonce?: number;
  prefillCustom?: { topic: string; stem: string; nonce: number } | null;
  embedded?: boolean;
}) {
  const [subMode, setSubMode] = useState<'room4' | 'pretest' | 'custom'>(initialSubMode ?? 'room4');
  const [activeSubject, setActiveSubject] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<0 | 1 | 2 | 3>(0);
  const [bankQuery, setBankQuery] = useState('');
  const [bankPage, setBankPage] = useState(1);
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
  const [customImage, setCustomImage] = useState<CompressedImage | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMsg, setOcrMsg] = useState('');
  const [ocrErr, setOcrErr] = useState('');

  const handleCustomImageFile = async (file: File | Blob) => {
    setOcrErr('');
    setOcrMsg('');
    try {
      const compressed = await compressImageFile(file);
      setCustomImage(compressed);
    } catch (err) {
      setOcrErr(err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    }
  };

  const handleCustomImageInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleCustomImageFile(file);
    e.target.value = '';
  };

  const handleCustomPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imgFile = extractImageFromClipboard(e);
    if (imgFile) {
      e.preventDefault();
      void handleCustomImageFile(imgFile);
    }
  };

  const handleExtractCustomImage = async () => {
    if (!customImage || ocrLoading) return;
    setOcrErr('');
    setOcrMsg('');
    const cfg = loadByokConfig();
    if (!isByokActive(cfg)) {
      setOcrErr('Hãy gắn API Key cá nhân (BYOK) trong Trợ lý Socratic (biểu tượng bánh răng góc trên) để trích xuất chữ & công thức từ ảnh.');
      return;
    }
    setOcrLoading(true);
    try {
      const res = await extractTextFromImageByok({ cfg, image: customImage });
      if (res.ok && res.text) {
        setCustomStem((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.text}` : res.text));
        setOcrMsg('Đã trích xuất chữ & công thức ($LaTeX$) từ ảnh. Bạn có thể kiểm tra lại và bấm sang Bước 2.');
      } else {
        setOcrErr(res.error || 'Không thể đọc nội dung từ ảnh.');
      }
    } finally {
      setOcrLoading(false);
    }
  };

  // Pre-Test 80/20 state
  const [preChoices, setPreChoices] = useState<Record<string, number>>({});
  const [preSubmitted, setPreSubmitted] = useState(false);
  const [pretestRound, setPretestRound] = useState(0);
  const [customSavedMsg, setCustomSavedMsg] = useState('');

  // Build clean horizontal Subject Filter Pill Bar combining user's selected_subjects + available pool subjects
  const subjectPills = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (s: string) => {
      const k = s.trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(s.trim());
    };
    for (const s of state.profile.selected_subjects ?? []) add(s);
    for (const q of practicePool) add(q.subject);
    return out;
  }, [state.profile.selected_subjects, practicePool]);

  const selectSubjectPill = (subject: string) => {
    setActiveSubject(subject);
    setQIndex(0);
    setBankPage(1);
    resetSteps();
  };

  useEffect(() => {
    if (launchNonce === 0) return;
    if (initialSubMode) {
      setSubMode(initialSubMode);
      resetSteps();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchNonce]);

  useEffect(() => {
    if (!prefillCustom) return;
    setSubMode('custom');
    setCustomTopic(prefillCustom.topic);
    setCustomStem(prefillCustom.stem);
    resetSteps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillCustom?.nonce]);

  const filteredPool = useMemo(() => {
    const bySubject =
      activeSubject === 'all'
        ? practicePool
        : practicePool.filter(
            (q) =>
              q.subject.toLowerCase() === activeSubject.toLowerCase() ||
              questionMatchesSubject(q, activeSubject),
          );
    const base = levelFilter === 0 ? bySubject : bySubject.filter((q) => q.bloom_level === levelFilter);
    const needle = bankQuery.trim().toLowerCase();
    if (!needle) return base;
    return base.filter(
      (q) =>
        q.id.toLowerCase().includes(needle) ||
        q.topic.toLowerCase().includes(needle) ||
        q.subject.toLowerCase().includes(needle) ||
        q.stem.toLowerCase().includes(needle),
    );
  }, [practicePool, activeSubject, levelFilter, bankQuery]);

  const bankSlice = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(filteredPool.length / 10));
    const safePage = Math.min(bankPage, maxPage);
    return {
      safePage,
      items: filteredPool.slice((safePage - 1) * 10, safePage * 10),
    };
  }, [filteredPool, bankPage]);

  const currentQ = filteredPool[qIndex % Math.max(1, filteredPool.length)];

  // Share ONLY safe context (NO answer_index or explanation) with the Socratic BYOK Chatbox
  useEffect(() => {
    if (!onActiveQuestionChange) return;
    if (subMode === 'room4' && currentQ) {
      onActiveQuestionChange({
        id: currentQ.id,
        subject: currentQ.subject,
        topic: currentQ.topic,
        bloom_level: currentQ.bloom_level,
        stem: currentQ.stem,
        trap_hint: currentQ.trap_hint,
        socratic_questions: currentQ.socratic_questions,
        step,
      });
    } else if (subMode === 'custom' && customStem.trim()) {
      onActiveQuestionChange({
        id: 'CUSTOM',
        subject: 'Đề tự dán',
        topic: customTopic.trim() || 'Chưa gắn nhãn',
        bloom_level: 2,
        stem: customStem.trim(),
        trap_hint: 'Gạch chân yêu cầu cuối và điều kiện biên.',
        socratic_questions: ['Dữ kiện cốt lõi dẫn tới công thức hoặc nguyên lý gốc nào?'],
        step,
      });
    } else {
      onActiveQuestionChange(null);
    }
    return () => {
      onActiveQuestionChange(null);
    };
  }, [subMode, currentQ, customStem, customTopic, step, onActiveQuestionChange]);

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
              subject: currentQ.subject,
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
      }, true);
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
    }, true);
    setSavedMsg('Đã lưu câu biến thể vào kho Active Recall & lịch Ebbinghaus (mốc đầu sau 24 giờ).');
    setVariantFront('');
    setVariantBack('');
  };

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
              subject: q.subject,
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
      {/* Header + Segmented Mode Bar */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            {!embedded ? (
              <h1 className="text-2xl font-bold text-heading tracking-tight">Phòng Thực hành Đọc đề – Feynman – Chavruta</h1>
            ) : (
              <h2 className="text-lg font-bold text-heading tracking-tight">Phòng Thực hành Đọc đề 4 bước – Feynman – Chavruta</h2>
            )}
            <p className="text-sm text-muted mt-1">
              Đáp án luôn <strong className="text-bad">khóa mặc định</strong> — tập trung từng bước một trên nền giấy đọc chuẩn.
            </p>
          </div>
          {(subMode === 'room4' || subMode === 'custom') && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                step <= 2 ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok'
              }`}
            >
              {step <= 2 ? <IconLock className="w-3.5 h-3.5" /> : <IconUnlock className="w-3.5 h-3.5" />}
              {step <= 2 ? 'Đáp án đang khóa' : 'Đã mở khóa phân tích'}
            </span>
          )}
        </div>

        <SegmentedTabs
          items={MODE_ITEMS}
          value={subMode}
          onChange={(id) => {
            setSubMode(id);
            resetSteps();
          }}
          ariaLabel="Chế độ thực hành"
        />
      </header>

      {/* PRE-TEST 80/20 MODE */}
      {subMode === 'pretest' && (
        <section className="space-y-4">
          <div className="callout text-xs">
            <strong>Chiến lược Pre-Test 80/20:</strong> Làm nhanh 6 câu trước khi đọc lý thuyết để lọc ra đúng 20% lỗ hổng cần học. Mọi câu sai tự động vào Sổ Lỗi Sai 20/80.
          </div>
          {pretestItems.map((q, i) => {
            const chosen = preChoices[q.id];
            const isCorrect = chosen === q.answer_index;
            return (
              <article key={q.id} className="paper-reading rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="font-bold text-heading">Câu {i + 1}/6 · {q.subject} — {q.topic}</span>
                  <span className={`px-2.5 py-0.5 rounded-full font-semibold ${BLOOM_BADGE[q.bloom_level]}`}>
                    {BLOOM_LABEL[q.bloom_level]}
                  </span>
                </div>
                <p className="text-sm whitespace-pre-line text-heading leading-relaxed"><MathText text={q.stem} /></p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 cursor-pointer transition-colors ${
                        preSubmitted
                          ? oi === q.answer_index
                            ? 'border-ok bg-ok-soft font-bold text-heading'
                            : chosen === oi
                            ? 'border-bad bg-bad-soft text-heading'
                            : 'border-rule bg-subtle text-body'
                          : chosen === oi
                          ? 'border-brand bg-brand-soft font-semibold text-heading'
                          : 'border-rule hover:border-brand text-heading'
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
                      <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> <MathText text={opt} /></span>
                    </label>
                  ))}
                </div>
                {preSubmitted && (
                  <div className={`text-xs p-3 rounded-xl border-l-4 ${isCorrect ? 'border-l-ok bg-ok-soft text-heading' : 'border-l-bad bg-bad-soft text-heading'}`}>
                    {isCorrect ? '✓ Đã nắm chắc — có thể bỏ qua phần lý thuyết này.' : <>✗ Lỗ hổng 20% cần học kỹ chuyên đề "{q.topic}". <MathText text={q.explanation} /></>}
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

      {/* 4-STEP PRACTICE ROOM */}
      {(subMode === 'room4' || subMode === 'custom') && (
        <section className="space-y-5">
          {subMode === 'room4' && (
            <div className="space-y-3">
              {/* Clean Horizontal Subject Filter Pill Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs" role="group" aria-label="Lọc môn luyện đề">
                <button
                  type="button"
                  aria-pressed={activeSubject === 'all'}
                  onClick={() => selectSubjectPill('all')}
                  className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeSubject === 'all'
                      ? 'border-brand bg-brand text-white'
                      : 'border-rule bg-card text-body hover:text-heading'
                  }`}
                >
                  Tất cả môn đã chọn
                </button>
                {subjectPills.map((subj) => {
                  const active = activeSubject.toLowerCase() === subj.toLowerCase();
                  return (
                    <button
                      key={subj}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectSubjectPill(subj)}
                      className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-rule bg-card text-body hover:border-brand hover:text-heading'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>

              {filteredPool.length === 0 && activeSubject !== 'all' && (
                <div className="card p-5 space-y-3 text-xs">
                  <div className="font-bold text-sm text-heading">
                    Môn/kỹ năng "{activeSubject}" chưa có câu trắc nghiệm dựng sẵn trong kho
                  </div>
                  <p className="text-body">
                    Bạn có thể tự dán bài tập của môn này vào Phòng 4 bước hoặc tải tài liệu lên <strong>Kho Nguồn cá nhân</strong> để tạo Active Recall & hỏi Socratic.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomTopic(activeSubject);
                        setSubMode('custom');
                        resetSteps();
                      }}
                      className="btn-primary text-xs min-h-[36px] px-3"
                    >
                      Tự dán đề cho "{activeSubject}"
                    </button>
                    {onOpenSources && (
                      <button type="button" onClick={onOpenSources} className="btn-secondary text-xs min-h-[36px] px-3">
                        Mở Kho Nguồn cá nhân
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {([0, 1, 2, 3] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => { setLevelFilter(lv); setQIndex(0); setBankPage(1); resetSteps(); }}
                      className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                        levelFilter === lv
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-rule bg-card text-body hover:text-heading'
                      }`}
                    >
                      {lv === 0 ? 'Tất cả cấp Bloom' : `Cấp ${lv}`}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={nextQuestion} className="btn-ghost text-xs min-h-[36px] px-3">
                  Đổi câu tiếp theo ({filteredPool.length ? (qIndex % filteredPool.length) + 1 : 0}/{filteredPool.length})
                </button>
              </div>

              <Accordion
                title="Danh sách Kho đề 80% theo nhánh"
                subtitle="Lọc lười theo nhánh hiện tại & phân trang 10 câu/trang để tránh lag"
                badge={`${filteredPool.length} câu`}
                className="shadow-none rounded-xl"
              >
                <div className="space-y-3">
                  <input
                    value={bankQuery}
                    onChange={(e) => { setBankQuery(e.target.value); setBankPage(1); }}
                    placeholder="Tìm theo mã câu, môn học hoặc chuyên đề..."
                    className="input text-xs min-h-[36px]"
                  />
                  {bankSlice.items.length === 0 ? (
                    <p className="text-xs text-muted">Không tìm thấy câu hỏi phù hợp.</p>
                  ) : (
                    <div className="divide-y divide-rule text-xs">
                      {bankSlice.items.map((item) => {
                        const globalIdx = filteredPool.findIndex((q) => q.id === item.id);
                        const isSelected = currentQ?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (globalIdx >= 0) {
                                setQIndex(globalIdx);
                                resetSteps();
                              }
                            }}
                            className={`w-full text-left py-2.5 px-2 rounded-lg flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected ? 'bg-brand-soft text-brand font-semibold' : 'hover:bg-subtle text-heading'
                            }`}
                          >
                            <span className="truncate min-w-0 flex-1">
                              <strong>{item.id}</strong> · {item.topic} — {item.stem.slice(0, 72)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${BLOOM_BADGE[item.bloom_level]}`}>
                              Cấp {item.bloom_level}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <Pagination page={bankSlice.safePage} totalItems={filteredPool.length} pageSize={10} onPageChange={setBankPage} />
                </div>
              </Accordion>
            </div>
          )}

          {/* Connected 4-Step Progress Stepper */}
          <ol className="card p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              [1, 'Khóa dữ kiện & Bẫy'],
              [2, 'Socrates & Trả lời thử'],
              [3, 'Feynman & Chavruta'],
              [4, 'Tự sinh câu biến thể'],
            ].map(([n, lbl]) => {
              const num = n as number;
              const isCurrent = step === num;
              const isDone = step > num;
              return (
                <li
                  key={num}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-colors ${
                    isCurrent
                      ? 'bg-brand-soft text-brand font-bold'
                      : isDone
                      ? 'bg-ok-soft text-ok font-semibold'
                      : 'text-muted'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isCurrent
                        ? 'bg-brand text-white'
                        : isDone
                        ? 'bg-ok text-white'
                        : 'bg-subtle text-muted border border-rule'
                    }`}
                  >
                    {isDone ? <IconCheck className="w-3.5 h-3.5" /> : num}
                  </span>
                  <span className="truncate">Bước {num} · {lbl}</span>
                </li>
              );
            })}
          </ol>

          {/* High-Contrast Pure-White Reading Paper */}
          {subMode === 'room4' && currentQ && (
            <article className="paper-reading rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-heading">
                  {currentQ.id} · {currentQ.subject} — {currentQ.topic}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <span className={`px-2.5 py-0.5 rounded-full font-semibold ${BLOOM_BADGE[currentQ.bloom_level]}`}>
                    {BLOOM_LABEL[currentQ.bloom_level]}
                  </span>
                  <span className="tag">{QUESTION_TYPE_LABEL[currentQ.type]}</span>
                </div>
              </div>
              <p className="text-base whitespace-pre-line font-medium text-heading leading-relaxed max-w-[75ch]">
                <MathText text={currentQ.stem} />
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-rule">
                <SourceBadge source={currentQ.source_reference} />
                <ReportErrorButton questionId={currentQ.id} onReport={onReportError} />
              </div>
            </article>
          )}

          {subMode === 'custom' && (
            <div className="paper-reading rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-heading">Nhập hoặc chụp ảnh đề bài (dán ảnh trực tiếp bằng Ctrl+V)</span>
                <label className="btn-secondary text-xs min-h-[34px] px-3 py-1 cursor-pointer">
                  <IconImage className="w-3.5 h-3.5 text-brand" />
                  Tải ảnh đề / vở ghi
                  <input type="file" accept="image/*" onChange={handleCustomImageInput} className="sr-only" />
                </label>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="label text-xs">Chuyên đề / Môn</label>
                  <input value={customTopic} onChange={(e) => setCustomTopic(e.target.value)} placeholder="VD: Phương trình mũ" className="input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label text-xs">Dán đề bài hoặc Ctrl+V ảnh bài tập (chỉ dùng cục bộ)</label>
                  <textarea
                    rows={3}
                    value={customStem}
                    onChange={(e) => setCustomStem(e.target.value)}
                    onPaste={handleCustomPaste}
                    placeholder="Dán nguyên văn đề bài hoặc dán ảnh (Ctrl+V) vào đây..."
                    className="input"
                  />
                </div>
              </div>
              {customImage && (
                <div className="rounded-xl border border-rule bg-subtle p-3 flex flex-wrap items-center gap-3">
                  <img src={customImage.dataUrl} alt="Ảnh đề bài đã nén" className="w-20 h-16 object-cover rounded-lg border border-rule" />
                  <div className="flex-1 min-w-[160px] space-y-1 text-xs">
                    <div className="font-semibold text-heading">Ảnh đã nén: {customImage.width}×{customImage.height}px · ~{customImage.sizeKB} KB</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={ocrLoading}
                        onClick={() => void handleExtractCustomImage()}
                        className="btn-primary text-xs min-h-[32px] px-3 py-1"
                      >
                        <IconSparkles className="w-3.5 h-3.5" />
                        {ocrLoading ? 'Đang trích xuất...' : 'Trích xuất chữ & công thức từ ảnh'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCustomImage(null); setOcrMsg(''); setOcrErr(''); }}
                        className="btn-ghost text-xs min-h-[32px] px-2 py-1"
                      >
                        <IconX className="w-3.5 h-3.5" />
                        Bỏ ảnh
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {ocrMsg && <p className="text-xs font-semibold text-ok">{ocrMsg}</p>}
              {ocrErr && <p className="text-xs font-semibold text-warn">{ocrErr}</p>}
              {customStem.trim() && (customStem.includes('$') || /[A-Z][a-z]?\d/.test(customStem)) && (
                <div className="rounded-xl border border-rule bg-subtle p-3 text-xs space-y-1">
                  <div className="font-bold text-muted">Xem trước công thức (KaTeX):</div>
                  <p className="text-sm text-heading whitespace-pre-line leading-relaxed">
                    <MathText text={customStem} />
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SINGLE ACTIVE STEP CARD */}
          {step === 1 && (
            <div className="card p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-heading">Bước 1 — Khóa dữ kiện & Nhận diện bẫy đề</h2>
                <p className="text-xs text-muted mt-0.5">Đáp án đang khóa. Gạch ra điều đề thực sự hỏi và điều kiện dễ sập bẫy.</p>
              </div>
              {subMode === 'room4' && currentQ && (
                <div className="callout-warn text-xs">
                  <strong>Gợi ý tầng 1 (Khóa dữ kiện / Bẫy đề):</strong> <MathText text={currentQ.trap_hint} />
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label text-xs">Yêu cầu cuối & Dữ kiện cốt lõi bạn gạch ra là gì?</label>
                  <textarea
                    rows={3}
                    value={lockedGivens}
                    onChange={(e) => setLockedGivens(e.target.value)}
                    placeholder="VD: Đề hỏi vận tốc lúc chạm đất, điều kiện g = 10 m/s², bỏ qua sức cản..."
                    className="input"
                  />
                </div>
                <div>
                  <label className="label text-xs">Điều kiện biên / Dữ kiện nhiễu / Bẫy cần tránh?</label>
                  <textarea
                    rows={3}
                    value={lockedTrap}
                    onChange={(e) => setLockedTrap(e.target.value)}
                    placeholder="VD: Khối lượng vật bị thừa; cần đổi đơn vị km/h sang m/s..."
                    className="input"
                  />
                </div>
              </div>
              <div className="space-y-2">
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
            </div>
          )}

          {step === 2 && (
            <div className="card p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-heading">Bước 2 — Truy vấn Socrates & Bắt buộc trả lời thử</h2>
                <p className="text-xs text-muted mt-0.5">Chọn đáp án và ghi suy luận trước khi mở khóa lời giải.</p>
              </div>
              <div className="callout-violet text-xs space-y-1.5">
                <div className="font-bold">Câu hỏi ngược Socrates (hãy tự trả lời trước khi mở đáp án):</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {(subMode === 'room4' && currentQ
                    ? currentQ.socratic_questions
                    : ['Dữ kiện cốt lõi dẫn tới công thức hoặc nguyên lý gốc nào?', 'Nếu bỏ điều kiện biên đó thì kết quả thay đổi ra sao?']
                  ).map((sq, i) => (
                    <li key={i}><MathText text={sq} /></li>
                  ))}
                </ul>
              </div>

              {subMode === 'room4' && currentQ && (
                <div className="space-y-2">
                  <span className="label text-xs">Chọn phương án trả lời thử của bạn:</span>
                  {currentQ.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={`flex items-start gap-3 p-3 rounded-xl border text-sm cursor-pointer transition-colors ${
                        chosenOpt === oi
                          ? 'border-brand bg-brand-soft font-semibold text-heading'
                          : 'border-rule bg-subtle hover:border-brand text-heading'
                      }`}
                    >
                      <input type="radio" name="trial_opt" checked={chosenOpt === oi} onChange={() => setChosenOpt(oi)} className="mt-1" />
                      <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> <MathText text={opt} /></span>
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
                  className="input"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-body cursor-pointer">
                <input type="checkbox" checked={unsure} onChange={(e) => setUnsure(e.target.checked)} />
                Đánh dấu "Chưa chắc chắn" (tự động lưu vào Sổ Lỗi Sai 20/80 kể cả khi chọn đúng)
              </label>

              <div className="flex flex-wrap gap-2">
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

          {step === 3 && (
            <div className="card p-6 space-y-5">
              <h2 className="text-lg font-bold text-heading">Bước 3 — Kiểm định Feynman & Phản biện Chavruta</h2>

              {subMode === 'room4' && currentQ && (
                <div className={chosenOpt === currentQ.answer_index ? 'callout-ok space-y-2' : 'callout-bad space-y-2'}>
                  <div className="font-bold">
                    {chosenOpt === currentQ.answer_index ? (
                      <>✓ Chính xác! Đáp án: {['A', 'B', 'C', 'D'][currentQ.answer_index]}. <MathText text={currentQ.options[currentQ.answer_index]} /></>
                    ) : (
                      <>✗ Chưa đúng (bạn chọn {chosenOpt !== null ? ['A', 'B', 'C', 'D'][chosenOpt] : '—'}). Đáp án đúng: {['A', 'B', 'C', 'D'][currentQ.answer_index]}. <MathText text={currentQ.options[currentQ.answer_index]} /></>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed"><MathText text={currentQ.explanation} /></p>
                  {(!(chosenOpt === currentQ.answer_index) || unsure) && (
                    <p className="text-xs font-semibold">→ Đã tự động ghi vào Sổ Lỗi Sai 20/80 & lên lịch ôn Ebbinghaus.</p>
                  )}
                </div>
              )}

              <div className="callout-violet text-sm space-y-1">
                <div className="font-bold">Câu hỏi phản biện ngược (Chavruta):</div>
                <p><MathText text={subMode === 'room4' && currentQ ? currentQ.reverse_question : 'Nếu đổi một dữ kiện đầu vào hoặc bỏ một giả thiết của đề này, kết luận còn đúng không?'} /></p>
              </div>

              <div>
                <label className="label text-xs">Kiểm định Feynman: Giải thích lại nguyên lý giải trong 2–3 câu đơn giản như nói cho trẻ 5 tuổi:</label>
                <textarea
                  rows={3}
                  value={feynmanText}
                  onChange={(e) => setFeynmanText(e.target.value)}
                  placeholder="Viết lại bằng lời của riêng bạn, không chép nguyên văn công thức..."
                  className="input"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs cursor-pointer bg-subtle p-3 rounded-xl border border-rule text-heading">
                <input type="checkbox" checked={readAloudDone} onChange={(e) => setReadAloudDone(e.target.checked)} />
                <span>Đã <strong>đọc to thành tiếng</strong> giải thích Feynman & đứng dậy vận động nhẹ để bơm oxy lên não.</span>
              </label>

              <Accordion
                title="Phản biện Chavruta nâng cao qua API AI cá nhân"
                badge={state.settings.ai_enabled ? 'Đã bật' : 'Tùy chọn · Offline'}
                badgeTone={state.settings.ai_enabled ? 'ok' : 'neutral'}
                className="shadow-none rounded-xl"
              >
                <div className="space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-body">
                      {state.settings.ai_enabled
                        ? 'Chỉ gửi đề bài và suy luận đã ẩn danh tới API riêng của bạn.'
                        : 'Đang tắt (chạy 100% offline). Có thể bật trong "Cài đặt & Dữ liệu".'}
                    </span>
                    <button
                      type="button"
                      disabled={!state.settings.ai_enabled || aiLoading}
                      onClick={runAiChavruta}
                      className="btn-secondary min-h-[34px] px-3 py-1 text-xs"
                    >
                      {aiLoading ? 'Đang gửi đề ẩn danh...' : 'Hỏi phản biện AI'}
                    </button>
                  </div>
                  {aiErr && <p className="text-bad font-semibold">{aiErr}</p>}
                  {aiReply && <div className="whitespace-pre-line bg-subtle p-3 rounded-xl border border-rule text-heading"><MathText text={aiReply} /></div>}
                </div>
              </Accordion>

              {subMode === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button type="button" onClick={saveCustomError} className="btn-secondary text-xs min-h-[38px] px-3">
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

          {step === 4 && (
            <form onSubmit={saveVariantToSrs} className="card p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-heading">Bước 4 — Tự sinh câu hỏi biến thể & Nạp vào lịch Ebbinghaus</h2>
                <p className="text-xs text-muted mt-0.5">
                  Tự chế 1 câu tương tự hoặc gài bẫy từ đề gốc để đưa vào lịch ôn 24h → 3d → 7d → 30d.
                </p>
              </div>
              <div>
                <label className="label text-xs">Câu hỏi biến thể (Mặt trước thẻ)</label>
                <textarea
                  rows={2}
                  value={variantFront}
                  onChange={(e) => setVariantFront(e.target.value)}
                  placeholder="VD: Nếu đề đổi chiều bất đẳng thức hoặc thêm điều kiện x > 0 thì kết quả đổi thế nào?"
                  className="input"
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
                  className="input"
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
