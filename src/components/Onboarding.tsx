// 4-Stage Onboarding Flow (~10–12 min): modern card-based stepper with pure-white diagnostic reading cards.
import React, { useMemo, useState } from 'react';
import { BLOOM_LABEL, type Question, type Track } from '../data/types';
import { TRAP_LABEL, type DiagAnswer, type MindState, type ThinkingStyle, type TrapId } from '../state/schema';
import { calibrationGap, normalizeSelfScore, scoreDiagnostic } from '../engine/calibration';
import { defaultSubjectsForTrack, inferTrackFromSubjects } from '../engine/subjects';
import { getCustomOnlySubjects, getMatchedBankSubjects } from '../data/questions';
import { validateScore, validateSleep, validateSlot, type Slot } from '../engine/validate';
import { uid } from '../engine/time';
import { SourceBadge } from './Common';
import { SubjectPicker } from './SubjectPicker';
import { IconCheck } from './Icons';

const TRACK_INFO: Record<Track, { title: string; sub: string; scoreLabel: string; max: number; step: number }> = {
  THPT_TLH: { title: 'Học sinh THPT (Toán – Lí – Hóa)', sub: 'Lớp 10, 11, 12 theo chương trình GDPT 2018', scoreLabel: 'Điểm trung bình tự đánh giá (0–10)', max: 10, step: 0.5 },
  IELTS: { title: 'Luyện thi IELTS', sub: 'Reading, Listening, Writing, Speaking', scoreLabel: 'Band tự đánh giá hiện tại (0–9)', max: 9, step: 0.5 },
  SKILL: { title: 'Tự học Kỹ năng / Lập trình', sub: 'Lập trình, Tư duy phản biện, Học cách học', scoreLabel: 'Mức tự đánh giá hiện tại (0–10)', max: 10, step: 0.5 },
};

export function Onboarding({
  initialState,
  getDiagnosticQuestions,
  onComplete,
}: {
  initialState: MindState;
  getDiagnosticQuestions: (track: Track, selectedSubjects?: string[]) => Question[];
  onComplete: (draft: MindState) => void;
}) {
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState('');

  // Stage 1
  const [track, setTrack] = useState<Track>((initialState.profile.track as Track) || 'THPT_TLH');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    initialState.profile.selected_subjects && initialState.profile.selected_subjects.length > 0
      ? initialState.profile.selected_subjects
      : defaultSubjectsForTrack((initialState.profile.track as Track) || 'THPT_TLH'),
  );
  const [gradeOrContext, setGradeOrContext] = useState(initialState.profile.grade_or_context || 'Lớp 11 · Tổ hợp A00 (Toán - Lí - Hóa)');
  const [selfScore, setSelfScore] = useState<number>(initialState.profile.self_score || 6.5);
  const [targetScore, setTargetScore] = useState<number>(initialState.profile.target_score || 8.5);
  const [deadline, setDeadline] = useState(initialState.profile.deadline || '');
  const [bigWhy, setBigWhy] = useState(initialState.profile.big_why || '');
  const [propheticEnabled, setPropheticEnabled] = useState(initialState.profile.prophetic_enabled);
  const [propheticGoal, setPropheticGoal] = useState(initialState.profile.prophetic_goal || '');

  // Stage 2 (6 balanced diagnostic items across ALL selected subjects, OR self-calibration for custom-only skills)
  const diagQuestions = useMemo(
    () => getDiagnosticQuestions(track, selectedSubjects),
    [track, selectedSubjects, getDiagnosticQuestions],
  );
  const matchedSubjects = useMemo(() => getMatchedBankSubjects(selectedSubjects), [selectedSubjects]);
  const customOnlySubjects = useMemo(() => getCustomOnlySubjects(selectedSubjects), [selectedSubjects]);
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [unsureMap, setUnsureMap] = useState<Record<string, boolean>>({});
  const [customSelfL1, setCustomSelfL1] = useState(60);
  const [customSelfL2, setCustomSelfL2] = useState(40);
  const [customSelfL3, setCustomSelfL3] = useState(20);
  const [customSampleProblem, setCustomSampleProblem] = useState('');

  // Stage 3 (Cognitive Audit)
  const [classAbsorption, setClassAbsorption] = useState(initialState.cognitive_audit.class_absorption || 3);
  const [encodingActive, setEncodingActive] = useState(initialState.cognitive_audit.encoding_active || 2);
  const [thinkingStyle, setThinkingStyle] = useState<ThinkingStyle>(initialState.cognitive_audit.thinking_style || 'LOGIC');
  const [questionReverse, setQuestionReverse] = useState(initialState.cognitive_audit.question_reverse_eng || 2);

  // Stage 4 (Objective & Subjective)
  const [longSlots, setLongSlots] = useState<Slot[]>(
    initialState.environment_and_bio.free_long_slots.length
      ? initialState.environment_and_bio.free_long_slots
      : [{ id: uid('l'), start: '19:30', end: '21:30', label: 'Tự học buổi tối' }],
  );
  const [microSlots, setMicroSlots] = useState<Slot[]>(
    initialState.environment_and_bio.free_micro_slots.length
      ? initialState.environment_and_bio.free_micro_slots
      : [{ id: uid('m'), start: '06:30', end: '06:50', label: 'Ôn thẻ sáng' }],
  );
  const [fixedSlots, setFixedSlots] = useState<Slot[]>(
    initialState.environment_and_bio.fixed_schedule.length
      ? initialState.environment_and_bio.fixed_schedule
      : [{ id: uid('f'), start: '07:00', end: '11:30', label: 'Học chính khóa / Làm việc' }],
  );
  const [newSlotKind, setNewSlotKind] = useState<'long' | 'micro' | 'fixed'>('long');
  const [newStart, setNewStart] = useState('15:00');
  const [newEnd, setNewEnd] = useState('17:00');
  const [newLabel, setNewLabel] = useState('');

  const [spaceQuality, setSpaceQuality] = useState(initialState.environment_and_bio.study_space_quality || 3);
  const [hasPartner, setHasPartner] = useState(initialState.environment_and_bio.has_peer_partner);
  const [bedTime, setBedTime] = useState(initialState.environment_and_bio.bed_time || '23:00');
  const [wakeTime, setWakeTime] = useState(initialState.environment_and_bio.wake_time || '06:30');
  const [siestaEnabled, setSiestaEnabled] = useState(initialState.environment_and_bio.siesta_enabled);
  const [postMealFatigue, setPostMealFatigue] = useState(initialState.environment_and_bio.post_meal_fatigue);
  const [exerciseFreq, setExerciseFreq] = useState(initialState.environment_and_bio.exercise_freq);
  const [waterLiters, setWaterLiters] = useState(initialState.environment_and_bio.water_liters || 1.5);
  const [weightKg, setWeightKg] = useState(initialState.environment_and_bio.weight_kg || 55);
  const [screenTime, setScreenTime] = useState(initialState.environment_and_bio.screen_time_hours || 3);
  const [studyHours, setStudyHours] = useState(initialState.environment_and_bio.study_hours_per_day || 3);
  const [progressFeeling, setProgressFeeling] = useState(initialState.environment_and_bio.progress_feeling || 3);
  const [triggers, setTriggers] = useState<TrapId[]>(initialState.environment_and_bio.distraction_triggers);

  const toggleTrigger = (t: TrapId) => {
    setTriggers((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : prev.length < 3 ? [...prev, t] : prev));
  };

  const addSlot = () => {
    const errMsg = validateSlot({ start: newStart, end: newEnd }, newSlotKind);
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setError('');
    const s: Slot = { id: uid(newSlotKind[0]), start: newStart, end: newEnd, label: newLabel.trim() || 'Khung giờ' };
    if (newSlotKind === 'long') setLongSlots((p) => [...p, s]);
    else if (newSlotKind === 'micro') setMicroSlots((p) => [...p, s]);
    else setFixedSlots((p) => [...p, s]);
    setNewLabel('');
  };

  const nextFromStage1 = () => {
    if (selectedSubjects.length === 0) return setError('Hãy chọn hoặc nhập ít nhất 1 môn học / kỹ năng.');
    const e1 = validateScore(track, selfScore);
    if (e1) return setError(`Điểm tự khai: ${e1}`);
    const e2 = validateScore(track, targetScore);
    if (e2) return setError(`Điểm mục tiêu: ${e2}`);
    if (targetScore < selfScore) return setError('Điểm mục tiêu nên lớn hơn hoặc bằng điểm tự khai hiện tại.');
    if (!bigWhy.trim()) return setError('Hãy ghi ít nhất 1 câu "Big Why" — lý do bạn thực sự cần đạt mục tiêu này.');
    setError('');
    setStage(2);
  };

  const nextFromStage2 = () => {
    if (diagQuestions.length > 0) {
      const unanswered = diagQuestions.filter((q) => choices[q.id] === undefined);
      if (unanswered.length > 0) {
        return setError(`Bạn còn ${unanswered.length} câu chưa chọn đáp án. Hãy hoàn thành đủ ${diagQuestions.length} câu để đo Calibration Gap chính xác.`);
      }
    }
    setError('');
    setStage(3);
  };

  const finishOnboarding = () => {
    const sleepCheck = validateSleep(bedTime, wakeTime);
    if (!sleepCheck.ok) return setError(sleepCheck.error ?? 'Giờ ngủ không hợp lệ.');

    const diagAnswers: DiagAnswer[] = diagQuestions.map((q) => {
      const chosen = choices[q.id] ?? -1;
      return {
        question_id: q.id,
        bloom_level: q.bloom_level,
        chosen,
        correct: chosen === q.answer_index,
        unsure: Boolean(unsureMap[q.id]),
      };
    });

    const self10 = normalizeSelfScore(track, selfScore);
    const calPayload =
      diagAnswers.length > 0
        ? (() => {
            const scored = scoreDiagnostic(diagAnswers);
            return {
              level1_pct: scored.level1_pct,
              level2_pct: scored.level2_pct,
              level3_pct: scored.level3_pct,
              actual_score10: scored.actual10,
              calibration_gap: calibrationGap(self10, scored.actual10),
            };
          })()
        : (() => {
            const avg10 = Math.round(((customSelfL1 + customSelfL2 + customSelfL3) / 30) * 10) / 10;
            return {
              level1_pct: customSelfL1,
              level2_pct: customSelfL2,
              level3_pct: customSelfL3,
              actual_score10: avg10,
              calibration_gap: calibrationGap(self10, avg10),
            };
          })();

    const seededSources = customSampleProblem.trim()
      ? [
          {
            id: uid('src'),
            title: `Bài mẫu khởi tạo (${selectedSubjects[0] || 'Tự học'})`,
            subject: selectedSubjects[0] || 'Khác',
            kind: 'problem' as const,
            content: customSampleProblem.trim(),
            created_at: new Date().toISOString(),
          },
          ...(initialState.data_collections.custom_sources ?? []),
        ]
      : initialState.data_collections.custom_sources ?? [];

    const draft: MindState = {
      ...initialState,
      meta: { ...initialState.meta, onboarding_done: true },
      profile: {
        ...initialState.profile,
        track,
        selected_subjects: selectedSubjects,
        grade_or_context: gradeOrContext.trim() || selectedSubjects.join(', '),
        self_score: selfScore,
        target_score: targetScore,
        prophetic_enabled: propheticEnabled,
        prophetic_goal: propheticEnabled ? propheticGoal.trim() : '',
        deadline,
        big_why: bigWhy.trim(),
      },
      calibration: {
        ...calPayload,
        self_score10: self10,
        detected_biases: [],
        diagnostic_answers: diagAnswers,
        taken_at: new Date().toISOString(),
      },
      data_collections: {
        ...initialState.data_collections,
        custom_sources: seededSources,
      },
      cognitive_audit: {
        class_absorption: classAbsorption,
        encoding_active: encodingActive,
        thinking_style: thinkingStyle,
        question_reverse_eng: questionReverse,
      },
      environment_and_bio: {
        fixed_schedule: fixedSlots,
        free_long_slots: longSlots,
        free_micro_slots: microSlots,
        study_space_quality: spaceQuality,
        has_peer_partner: hasPartner,
        weight_kg: weightKg,
        bed_time: bedTime,
        wake_time: wakeTime,
        sleep_hours: Math.round(sleepCheck.hours * 10) / 10,
        siesta_enabled: siestaEnabled,
        post_meal_fatigue: postMealFatigue,
        exercise_freq: exerciseFreq,
        water_liters: waterLiters,
        screen_time_hours: screenTime,
        study_hours_per_day: studyHours,
        progress_feeling: progressFeeling,
        distraction_triggers: triggers,
        continuous_study_min: initialState.environment_and_bio.continuous_study_min ?? 0,
        last_break_at: initialState.environment_and_bio.last_break_at ?? '',
      },
    };
    onComplete(draft);
  };

  const trackMeta = TRACK_INFO[track];

  return (
    <main className="flex-1 bg-canvas text-body px-4 py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-heading tracking-tight">Khảo sát chẩn đoán đầu vào (4 giai đoạn)</h1>
            <span className="px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
              Giai đoạn {stage} / 4
            </span>
          </div>
          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              [1, 'Bối cảnh & Mục tiêu'],
              [2, 'Test 3 cấp Bloom'],
              [3, 'Kiểm toán tư duy'],
              [4, 'Lịch & Sinh học'],
            ].map(([n, label]) => {
              const num = n as number;
              const isCur = stage === num;
              const isDone = stage > num;
              return (
                <li
                  key={num}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl ${
                    isCur ? 'bg-brand-soft text-brand font-bold' : isDone ? 'bg-ok-soft text-ok font-semibold' : 'bg-subtle text-muted'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isCur ? 'bg-brand text-white' : isDone ? 'bg-ok text-white' : 'bg-card border border-rule'
                    }`}
                  >
                    {isDone ? <IconCheck className="w-3 h-3" /> : num}
                  </span>
                  <span className="truncate">{label}</span>
                </li>
              );
            })}
          </ol>
        </header>

        {error && <div role="alert" className="callout-bad font-semibold text-sm">{error}</div>}

        {/* STAGE 1 */}
        {stage === 1 && (
          <section className="card p-6 space-y-5">
            <div>
              <span className="label">Chọn nhánh mục tiêu học tập</span>
              <div className="grid sm:grid-cols-3 gap-3 mt-1.5">
                {(Object.keys(TRACK_INFO) as Track[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTrack(t);
                      setSelectedSubjects(defaultSubjectsForTrack(t));
                      setChoices({});
                      setUnsureMap({});
                      if (t === 'IELTS') {
                        setGradeOrContext('Mục tiêu 4 kỹ năng (ưu tiên Reading & Writing)');
                        setSelfScore(5.5);
                        setTargetScore(7.0);
                      } else if (t === 'SKILL') {
                        setGradeOrContext('Tự học Lập trình JavaScript/Python & Tư duy phản biện');
                        setSelfScore(5.0);
                        setTargetScore(8.0);
                      } else {
                        setGradeOrContext('Lớp 11 · Tổ hợp A00 (Toán - Lí - Hóa)');
                        setSelfScore(6.5);
                        setTargetScore(8.5);
                      }
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      track === t
                        ? 'border-brand bg-brand-soft text-heading'
                        : 'border-rule bg-subtle hover:border-brand text-heading'
                    }`}
                  >
                    <div className="font-bold text-sm">{TRACK_INFO[t].title}</div>
                    <div className="text-xs text-muted mt-1">{TRACK_INFO[t].sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Select Subject & Custom Skill Picker */}
            <div className="rounded-xl border border-rule bg-subtle/50 p-4">
              <SubjectPicker
                selected={selectedSubjects}
                onChange={(next) => {
                  setSelectedSubjects(next);
                  setTrack(inferTrackFromSubjects(next, track));
                  setChoices({});
                  setUnsureMap({});
                }}
                onSelectPreset={(preset) => {
                  setTrack(preset.track);
                  setGradeOrContext(preset.label);
                  setChoices({});
                  setUnsureMap({});
                }}
                inputId="onboarding-subject-input"
              />
            </div>

            <div>
              <label htmlFor="grade-ctx" className="label">Lớp / Bối cảnh học tập (tùy chỉnh)</label>
              <input id="grade-ctx" value={gradeOrContext} onChange={(e) => setGradeOrContext(e.target.value)} className="input" />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="self-score" className="label text-xs">{trackMeta.scoreLabel}</label>
                <input id="self-score" type="number" min={0} max={trackMeta.max} step={trackMeta.step} value={selfScore} onChange={(e) => setSelfScore(Number(e.target.value))} className="input" />
              </div>
              <div>
                <label htmlFor="target-score" className="label text-xs">Điểm / Band mục tiêu</label>
                <input id="target-score" type="number" min={0} max={trackMeta.max} step={trackMeta.step} value={targetScore} onChange={(e) => setTargetScore(Number(e.target.value))} className="input" />
              </div>
              <div>
                <label htmlFor="deadline" className="label text-xs">Hạn chót (Deadline)</label>
                <input id="deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="input" />
              </div>
            </div>

            <div>
              <label htmlFor="big-why" className="label">Big Why — Tại sao mục tiêu này thực sự quan trọng với bạn?</label>
              <textarea
                id="big-why"
                rows={2}
                value={bigWhy}
                onChange={(e) => setBigWhy(e.target.value)}
                placeholder="Ví dụ: Đậu ngành Khoa học Máy tính để tự chủ nghề nghiệp, không còn học đối phó..."
                className="input"
              />
            </div>

            <div className="rounded-xl border border-rule p-4 space-y-2.5 bg-violet-ui-soft">
              <label className="flex items-center gap-2 text-sm font-semibold text-heading cursor-pointer">
                <input type="checkbox" checked={propheticEnabled} onChange={(e) => setPropheticEnabled(e.target.checked)} />
                Kích hoạt Mục tiêu Tiên tri (Tư duy Do Thái — kéo giãn mục tiêu 3–10×)
              </label>
              {propheticEnabled && (
                <input
                  value={propheticGoal}
                  onChange={(e) => setPropheticGoal(e.target.value)}
                  placeholder="Ví dụ: Nằm trong top 1% kỳ thi thử tỉnh / đạt IELTS 8.0 trong 6 tháng..."
                  className="input bg-card"
                />
              )}
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={nextFromStage1} className="btn-hero px-6">
                Sang Giai đoạn 2: Bài Test 3 cấp độ Bloom
              </button>
            </div>
          </section>
        )}

        {/* STAGE 2 */}
        {stage === 2 && (
          <section className="space-y-4">
            {diagQuestions.length > 0 ? (
              <>
                <div className="callout text-xs space-y-1">
                  <div>
                    Bài test gồm <strong>{diagQuestions.length} câu cân bằng theo Tháp Bloom</strong> (2 Cấp 1 · 2 Cấp 2 · 2 Cấp 3), phân bổ đều trên:{' '}
                    <strong>{matchedSubjects.join(', ')}</strong>. Đáp án chỉ công bố sau khi hoàn tất để tính <strong>Calibration Gap</strong>.
                  </div>
                  {customOnlySubjects.length > 0 && (
                    <div className="text-muted">
                      Các kỹ năng tự chọn chưa có ngân hàng câu sẵn ({customOnlySubjects.join(', ')}) có thể luyện ngay trong <strong>Kho Nguồn cá nhân</strong> sau khi vào app.
                    </div>
                  )}
                </div>

                {diagQuestions.map((q, idx) => (
                  <article key={q.id} className="paper-reading rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand font-bold">{q.subject}</span>
                        <span className="font-bold text-heading">Câu {idx + 1}/{diagQuestions.length} · {q.topic}</span>
                      </div>
                      <span className="tag">{BLOOM_LABEL[q.bloom_level]}</span>
                    </div>
                <p className="text-sm whitespace-pre-line font-medium text-heading leading-relaxed">{q.stem}</p>
                <div className="space-y-2">
                  {q.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-sm cursor-pointer transition-colors ${
                        choices[q.id] === oi
                          ? 'border-brand bg-brand-soft font-semibold text-heading'
                          : 'border-rule hover:border-brand text-heading'
                      }`}
                    >
                      <input type="radio" name={`diag_${q.id}`} checked={choices[q.id] === oi} onChange={() => setChoices((prev) => ({ ...prev, [q.id]: oi }))} className="mt-1" />
                      <span><strong>{['A', 'B', 'C', 'D'][oi]}.</strong> {opt}</span>
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rule">
                  <label className="flex items-center gap-2 text-xs text-body cursor-pointer">
                    <input type="checkbox" checked={Boolean(unsureMap[q.id])} onChange={(e) => setUnsureMap((p) => ({ ...p, [q.id]: e.target.checked }))} />
                    Chưa chắc chắn (đưa vào Sổ Lỗi Sai)
                  </label>
                  <SourceBadge source={q.source_reference} />
                </div>
              </article>
            ))}
              </>
            ) : (
              <div className="card p-6 space-y-4">
                <div className="callout text-xs">
                  Các kỹ năng bạn chọn (<strong>{selectedSubjects.join(', ')}</strong>) chưa có ngân hàng câu trắc nghiệm dựng sẵn — hãy <strong>tự hiệu chuẩn nhanh theo 3 tầng Bloom</strong> và dán 1 đề/bài mẫu (tùy chọn) vào Kho Nguồn cá nhân.
                </div>
                <div className="grid sm:grid-cols-3 gap-4 text-xs">
                  <label className="space-y-1 font-semibold text-heading">
                    Cấp 1 · Nhớ & Hiểu ({customSelfL1}%)
                    <input type="range" min={0} max={100} step={10} value={customSelfL1} onChange={(e) => setCustomSelfL1(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                  <label className="space-y-1 font-semibold text-heading">
                    Cấp 2 · Vận dụng ({customSelfL2}%)
                    <input type="range" min={0} max={100} step={10} value={customSelfL2} onChange={(e) => setCustomSelfL2(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                  <label className="space-y-1 font-semibold text-heading">
                    Cấp 3 · Phản biện/Sáng tạo ({customSelfL3}%)
                    <input type="range" min={0} max={100} step={10} value={customSelfL3} onChange={(e) => setCustomSelfL3(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                </div>
                <div>
                  <label className="label text-xs">Dán 1 bài tập hoặc ghi chú mẫu của kỹ năng này (tùy chọn)</label>
                  <textarea
                    rows={3}
                    value={customSampleProblem}
                    onChange={(e) => setCustomSampleProblem(e.target.value)}
                    placeholder="Dán nội dung bạn đang học để MindOS tự nạp vào Kho Nguồn cá nhân..."
                    className="input text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-between gap-3">
              <button type="button" onClick={() => setStage(1)} className="btn-ghost">Quay lại Giai đoạn 1</button>
              <button type="button" onClick={nextFromStage2} className="btn-primary">Sang Giai đoạn 3: Kiểm toán tư duy</button>
            </div>
          </section>
        )}

        {/* STAGE 3 */}
        {stage === 3 && (
          <section className="card p-6 space-y-5">
            <p className="text-sm text-muted">Trả lời trung thực theo tình huống thực tế (thang 1–5) để Rule Engine kê đúng kỹ thuật.</p>

            <div className="rounded-xl border border-rule bg-subtle p-4 space-y-2">
              <label className="label">1. Tốc độ hiểu bài ngay trên lớp / khi xem bài giảng ({classAbsorption}/5)</label>
              <p className="text-xs text-muted">1 = Thường mất tập trung · 3 = Chép kịp nhưng quên nhanh · 5 = Hiểu bản chất ngay</p>
              <input type="range" min={1} max={5} value={classAbsorption} onChange={(e) => setClassAbsorption(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            <div className="rounded-xl border border-rule bg-subtle p-4 space-y-2">
              <label className="label">2. Cách học thuộc & ghi nhớ hiện tại ({encodingActive}/5)</label>
              <p className="text-xs text-muted">1 = Chỉ đọc lại và tô màu · 3 = Có tóm tắt · 5 = Dùng Active Recall & Ebbinghaus</p>
              <input type="range" min={1} max={5} value={encodingActive} onChange={(e) => setEncodingActive(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            <div className="rounded-xl border border-rule bg-subtle p-4 space-y-2.5">
              <span className="label">3. Khuynh hướng tư duy chủ đạo khi gặp kiến thức mới</span>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(
                  [
                    ['LOGIC', 'Suy luận logic bản chất', 'Thích hiểu "vì sao" và tự suy công thức'],
                    ['VISUAL', 'Hình ảnh & liên tưởng', 'Nhớ nhanh khi vẽ sơ đồ / tưởng tượng'],
                    ['ROTE', 'Đang quen học vẹt', 'Chép thuộc lòng, dễ chán lý thuyết khô'],
                  ] as const
                ).map(([v, title, desc]) => (
                  <label
                    key={v}
                    className={`p-3 rounded-xl border cursor-pointer text-sm transition-colors ${
                      thinkingStyle === v ? 'border-brand bg-brand-soft text-heading' : 'border-rule bg-card hover:border-brand text-heading'
                    }`}
                  >
                    <input type="radio" name="thinking_style" checked={thinkingStyle === v} onChange={() => setThinkingStyle(v)} className="mr-2" />
                    <span className="font-bold">{title}</span>
                    <div className="text-xs text-muted mt-1">{desc}</div>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-rule bg-subtle p-4 space-y-2">
              <label className="label">4. Mức độ áp dụng Đọc đề – Hiểu đề – Tự đặt câu hỏi ({questionReverse}/5)</label>
              <p className="text-xs text-muted">1 = Đọc lướt rồi tra đáp án · 3 = Gạch chân dữ kiện · 5 = Bóc bẫy đề & chế biến thể</p>
              <input type="range" min={1} max={5} value={questionReverse} onChange={(e) => setQuestionReverse(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            <div className="flex justify-between gap-3">
              <button type="button" onClick={() => setStage(2)} className="btn-ghost">Quay lại Giai đoạn 2</button>
              <button type="button" onClick={() => { setError(''); setStage(4); }} className="btn-primary">Sang Giai đoạn 4: Lịch trình & Sinh học</button>
            </div>
          </section>
        )}

        {/* STAGE 4 */}
        {stage === 4 && (
          <section className="space-y-5">
            <div className="card p-6 space-y-4">
              <h2 className="text-base font-bold text-heading">A. Yếu tố khách quan: Lịch trình & Môi trường</h2>
              <div className="grid sm:grid-cols-4 gap-2.5 items-end">
                <div>
                  <label className="label text-xs">Loại khung giờ</label>
                  <select value={newSlotKind} onChange={(e) => setNewSlotKind(e.target.value as 'long' | 'micro' | 'fixed')} className="input text-xs">
                    <option value="long">Rảnh dài (≥ 90p)</option>
                    <option value="micro">Rảnh vụn (15–30p)</option>
                    <option value="fixed">Lịch cố định</option>
                  </select>
                </div>
                <div>
                  <label className="label text-xs">Bắt đầu</label>
                  <input type="time" value={newStart} onChange={(e) => setNewStart(e.target.value)} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Kết thúc</label>
                  <input type="time" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Nhãn</label>
                  <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="VD: Tối tự học" className="input text-xs" />
                </div>
              </div>
              <button type="button" onClick={addSlot} className="btn-secondary text-xs min-h-[36px] px-3 py-1">Thêm khung giờ</button>

              <div className="grid sm:grid-cols-3 gap-3 text-xs pt-1">
                {[
                  ['Khung rảnh dài (≥90p)', longSlots, setLongSlots],
                  ['Khung rảnh vụn (15–30p)', microSlots, setMicroSlots],
                  ['Lịch cố định', fixedSlots, setFixedSlots],
                ].map(([title, list, setter]) => (
                  <div key={title as string} className="rounded-xl border border-rule bg-subtle p-3 space-y-1.5">
                    <div className="font-bold text-heading">{title as string}</div>
                    {(list as Slot[]).length === 0 && <p className="text-muted">Chưa có</p>}
                    {(list as Slot[]).map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-1 bg-card border border-rule rounded-lg px-2 py-1 text-heading">
                        <span>{s.start}–{s.end} · {s.label}</span>
                        <button
                          type="button"
                          onClick={() => (setter as React.Dispatch<React.SetStateAction<Slot[]>>)((p) => p.filter((x) => x.id !== s.id))}
                          className="text-bad font-bold px-1 cursor-pointer"
                          aria-label={`Xóa ${s.label}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="label text-xs">Chất lượng không gian học ({spaceQuality}/5)</label>
                  <input type="range" min={1} max={5} value={spaceQuality} onChange={(e) => setSpaceQuality(Number(e.target.value))} className="w-full accent-indigo-600" />
                </div>
                <label className="flex items-center gap-2 text-sm text-heading cursor-pointer pt-4">
                  <input type="checkbox" checked={hasPartner} onChange={(e) => setHasPartner(e.target.checked)} />
                  Có bạn đồng hành / đối tác học (Peer Pressure tích cực)
                </label>
              </div>
            </div>

            <div className="card p-6 space-y-4">
              <h2 className="text-base font-bold text-heading">B. Yếu tố chủ quan: Sinh học não bộ & Bẫy tâm lý</h2>
              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="label text-xs">Giờ đi ngủ</label>
                  <input type="time" value={bedTime} onChange={(e) => setBedTime(e.target.value)} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Giờ thức dậy</label>
                  <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Cân nặng (kg)</label>
                  <input type="number" min={25} max={200} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Nước hiện tại (L/ngày)</label>
                  <input type="number" min={0} max={6} step={0.25} value={waterLiters} onChange={(e) => setWaterLiters(Number(e.target.value))} className="input text-xs" />
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="label text-xs">Vận động (buổi/tuần)</label>
                  <input type="number" min={0} max={14} value={exerciseFreq} onChange={(e) => setExerciseFreq(Number(e.target.value))} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Screen Time (h/ngày)</label>
                  <input type="number" min={0} max={16} step={0.5} value={screenTime} onChange={(e) => setScreenTime(Number(e.target.value))} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Giờ học hiện tại (h/ngày)</label>
                  <input type="number" min={0} max={16} step={0.5} value={studyHours} onChange={(e) => setStudyHours(Number(e.target.value))} className="input text-xs" />
                </div>
                <div>
                  <label className="label text-xs">Cảm nhận tiến bộ ({progressFeeling}/5)</label>
                  <input type="range" min={1} max={5} value={progressFeeling} onChange={(e) => setProgressFeeling(Number(e.target.value))} className="w-full mt-2 accent-indigo-600" />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-sm text-heading">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={postMealFatigue} onChange={(e) => setPostMealFatigue(e.target.checked)} />
                  Hay buồn ngủ sau ăn
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={siestaEnabled} onChange={(e) => setSiestaEnabled(e.target.checked)} />
                  Có thói quen ngủ trưa Siesta
                </label>
              </div>

              <div>
                <span className="label">Chọn tối đa 3 bẫy tâm lý bạn hay gặp nhất:</span>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {(Object.keys(TRAP_LABEL) as TrapId[]).map((t) => {
                    const active = triggers.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTrigger(t)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-full border cursor-pointer transition-colors ${
                          active
                            ? 'border-brand bg-brand-soft text-brand'
                            : 'border-rule bg-subtle text-body hover:border-brand'
                        }`}
                      >
                        {active ? '✓ ' : ''}{TRAP_LABEL[t]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-between gap-3">
              <button type="button" onClick={() => setStage(3)} className="btn-ghost">Quay lại Giai đoạn 3</button>
              <button type="button" onClick={finishOnboarding} className="btn-hero px-6">
                Hoàn tất & Kê đơn Phác đồ 20/80
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
