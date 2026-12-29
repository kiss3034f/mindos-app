// Tab 2 — Trạm Tập trung & Time Blocking (Circular Focus Timer Hero + Collapsible Companion Cards).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MindState } from '../state/schema';
import { buildTimeBlocks } from '../engine/schedule';
import { filterLoad } from '../engine/filter';
import { galpin } from '../engine/water';
import { addDaysISO, todayISO, uid } from '../engine/time';
import { DIGITAL_MINIMALISM_4, FOCUS_LADDER_6 } from '../data/knowledge';
import { Accordion } from '../components/Common';
import {
  IconCheck,
  IconChevronDown,
  IconDroplet,
  IconPause,
  IconPlay,
  IconPrinter,
  IconReset,
} from '../components/Icons';

export type TimerMode = 'parkinson20' | 'kaizen6' | 'p30_5' | 'block50_10' | 'block90_20';

const TIMER_CONFIG: Record<TimerMode, { label: string; workMin: number; breakMin: number; desc: string }> = {
  parkinson20: { label: 'Parkinson 20p', workMin: 20, breakMin: 5, desc: 'Ép deadline ngắn — bắt buộc nhập 1 đầu việc siêu cụ thể.' },
  kaizen6: { label: 'Kaizen 6p', workMin: 6, breakMin: 2, desc: 'Khởi động 6 phút siêu nhẹ để phá ma sát và cứu chuỗi Seinfeld.' },
  p30_5: { label: 'Hẹn giờ 30 / 5', workMin: 30, breakMin: 5, desc: 'Chống học giả vờ, giữ nhịp tỉnh táo đều đặn.' },
  block50_10: { label: 'Block 50 / 10', workMin: 50, breakMin: 10, desc: 'Deep Work tỷ lệ làm/nghỉ ~80/20.' },
  block90_20: { label: 'Block 90 / 20', workMin: 90, breakMin: 20, desc: 'Khối siêu tập trung 1 chu kỳ BRAC (nghỉ sâu 20p).' },
};

const INTERO_PHASES: Record<'calm' | 'alert', { label: string; sec: number }[]> = {
  calm: [
    { label: 'Hít vào nhẹ qua mũi', sec: 4 },
    { label: 'Thở ra dài, chậm, thả lỏng vai', sec: 7 },
    { label: 'Mở rộng tầm nhìn ngoại vi (nhìn xa)', sec: 5 },
  ],
  alert: [
    { label: 'Hít sâu mạnh bằng mũi', sec: 2 },
    { label: 'Thở ra ngắn có kiểm soát', sec: 2 },
    { label: 'Đứng dậy nhảy nhẹ / Squat', sec: 10 },
  ],
};

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const RING_RADIUS = 96;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function Tab2Focus({
  state,
  onUpdateState,
  initialMode,
  initialDistractionFree = false,
  initialZanshinOpen = false,
  launchNonce = 0,
  embedded = false,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  initialMode?: TimerMode;
  initialDistractionFree?: boolean;
  initialZanshinOpen?: boolean;
  launchNonce?: number;
  embedded?: boolean;
}) {
  const blocks = useMemo(() => buildTimeBlocks(state), [state]);
  const today = todayISO();

  // Distraction-free Zen mode (auto-enabled when launched from Intent Launcher #1)
  const [distractionFree, setDistractionFree] = useState(initialDistractionFree);

  // Zanshin Ritual (inline collapsible toggle inside timer card)
  const [zanshinOpen, setZanshinOpen] = useState(initialZanshinOpen);
  const [zanshinChecked, setZanshinChecked] = useState<Record<number, boolean>>({});
  const [newRitual, setNewRitual] = useState('');

  // Timer (drift-free end timestamp)
  const [mode, setMode] = useState<TimerMode>(initialMode ?? 'parkinson20');
  const [taskInput, setTaskInput] = useState('');
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [secondsLeft, setSecondsLeft] = useState(TIMER_CONFIG[initialMode ?? 'parkinson20'].workMin * 60);
  const endAtRef = useRef<number | null>(null);
  const [timerErr, setTimerErr] = useState('');
  const [pledgeSavedMsg, setPledgeSavedMsg] = useState('');

  // Apply preset when launched explicitly from Hôm nay / Kho Phương pháp
  useEffect(() => {
    if (launchNonce === 0) return;
    if (initialMode && !running) {
      endAtRef.current = null;
      setMode(initialMode);
      setPhase('work');
      setSecondsLeft(TIMER_CONFIG[initialMode].workMin * 60);
      setTimerErr('');
    }
    setDistractionFree(Boolean(initialDistractionFree));
    if (initialZanshinOpen) setZanshinOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchNonce]);

  // Interoception phase-timed pacer
  const [interoMode, setInteroMode] = useState<'calm' | 'alert' | null>(null);
  const [interoIdx, setInteroIdx] = useState(0);
  const [interoSecLeft, setInteroSecLeft] = useState(0);

  // Sabbath / Sprint mode toggle
  const [weekPickMode, setWeekPickMode] = useState<'sabbath' | 'sprint'>('sabbath');

  // Sticky Monkey Inbox
  const [monkeyText, setMonkeyText] = useState('');

  // Loss Aversion Pledge (synced with external state changes)
  const [pledgeText, setPledgeText] = useState(state.active_playbook.loss_aversion_pledge);
  const [pledgePartner, setPledgePartner] = useState(state.active_playbook.pledge_partner);
  const [pledgePenalty, setPledgePenalty] = useState(state.active_playbook.pledge_penalty);

  useEffect(() => {
    setPledgeText(state.active_playbook.loss_aversion_pledge);
    setPledgePartner(state.active_playbook.pledge_partner);
    setPledgePenalty(state.active_playbook.pledge_penalty);
  }, [state.active_playbook.loss_aversion_pledge, state.active_playbook.pledge_partner, state.active_playbook.pledge_penalty]);

  const continuousMin = state.environment_and_bio.continuous_study_min ?? 0;
  const hydrationCue = useMemo(() => galpin(state.environment_and_bio.weight_kg || 55), [state.environment_and_bio.weight_kg]);

  const todayLoggedMin = useMemo(() => {
    return state.data_collections.focus_sessions
      .filter((s) => s.started_at.slice(0, 10) === today)
      .reduce((acc, s) => acc + s.minutes, 0);
  }, [state.data_collections.focus_sessions, today]);

  const totalPhaseSec = (phase === 'work' ? TIMER_CONFIG[mode].workMin : TIMER_CONFIG[mode].breakMin) * 60;
  const ringProgress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalPhaseSec)));
  const dashOffset = RING_CIRCUMFERENCE * (1 - ringProgress);

  const activeElapsedMin = phase === 'work' ? Math.max(0, Math.floor((TIMER_CONFIG[mode].workMin * 60 - secondsLeft) / 60)) : 0;
  const load = filterLoad(continuousMin + activeElapsedMin, todayLoggedMin + activeElapsedMin);

  useEffect(() => {
    if (!running) {
      endAtRef.current = null;
      return;
    }
    if (endAtRef.current === null) {
      endAtRef.current = Date.now() + secondsLeft * 1000;
    }
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil(((endAtRef.current ?? Date.now()) - Date.now()) / 1000));
      if (remaining <= 0) {
        endAtRef.current = null;
        setRunning(false);
        if (phase === 'work') {
          const worked = TIMER_CONFIG[mode].workMin;
          onUpdateState((st) => ({
            ...st,
            environment_and_bio: {
              ...st.environment_and_bio,
              continuous_study_min: (st.environment_and_bio.continuous_study_min ?? 0) + worked,
            },
            data_collections: {
              ...st.data_collections,
              focus_sessions: [
                {
                  id: uid('fs'),
                  mode,
                  task: taskInput.trim() || 'Phiên tập trung',
                  minutes: worked,
                  started_at: new Date().toISOString(),
                  completed: true,
                },
                ...st.data_collections.focus_sessions,
              ].slice(0, 100),
              seinfeld_streak_dates: st.data_collections.seinfeld_streak_dates.includes(today)
                ? st.data_collections.seinfeld_streak_dates
                : [...st.data_collections.seinfeld_streak_dates, today],
            },
          }));
          setPhase('break');
          setSecondsLeft(TIMER_CONFIG[mode].breakMin * 60);
        } else {
          onUpdateState((st) => ({
            ...st,
            environment_and_bio: {
              ...st.environment_and_bio,
              continuous_study_min: 0,
              last_break_at: new Date().toISOString(),
            },
          }));
          setPhase('work');
          setSecondsLeft(TIMER_CONFIG[mode].workMin * 60);
        }
      } else {
        setSecondsLeft(remaining);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running, phase, mode, taskInput, today, onUpdateState]);

  // Phase-timed Interoception pacer
  useEffect(() => {
    if (!interoMode) return;
    const phases = INTERO_PHASES[interoMode];
    setInteroIdx(0);
    setInteroSecLeft(phases[0].sec);
    let idx = 0;
    let sec = phases[0].sec;
    const id = window.setInterval(() => {
      sec -= 1;
      if (sec <= 0) {
        idx = (idx + 1) % phases.length;
        sec = phases[idx].sec;
        setInteroIdx(idx);
      }
      setInteroSecLeft(sec);
    }, 1000);
    return () => window.clearInterval(id);
  }, [interoMode]);

  const switchMode = (m: TimerMode) => {
    endAtRef.current = null;
    setRunning(false);
    setMode(m);
    setPhase('work');
    setSecondsLeft(TIMER_CONFIG[m].workMin * 60);
    setTimerErr('');
  };

  const startTimer = () => {
    if (mode === 'parkinson20' && !taskInput.trim()) {
      setTimerErr('Chế độ Parkinson 20p bắt buộc bạn nhập 1 đầu việc siêu cụ thể trước khi bấm Chạy.');
      return;
    }
    setTimerErr('');
    endAtRef.current = Date.now() + secondsLeft * 1000;
    setRunning(true);
  };

  const completeNow = () => {
    endAtRef.current = null;
    setRunning(false);
    const worked = Math.max(1, Math.round((TIMER_CONFIG[mode].workMin * 60 - secondsLeft) / 60) || TIMER_CONFIG[mode].workMin);
    onUpdateState((st) => ({
      ...st,
      environment_and_bio: {
        ...st.environment_and_bio,
        continuous_study_min: (st.environment_and_bio.continuous_study_min ?? 0) + worked,
      },
      data_collections: {
        ...st.data_collections,
        focus_sessions: [
          { id: uid('fs'), mode, task: taskInput.trim() || 'Phiên tập trung', minutes: worked, started_at: new Date().toISOString(), completed: true },
          ...st.data_collections.focus_sessions,
        ].slice(0, 100),
        seinfeld_streak_dates: st.data_collections.seinfeld_streak_dates.includes(today)
          ? st.data_collections.seinfeld_streak_dates
          : [...st.data_collections.seinfeld_streak_dates, today],
      },
    }), true);
    setSecondsLeft(TIMER_CONFIG[mode].workMin * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const streakDays = useMemo(() => {
    const arr: string[] = [];
    for (let i = 29; i >= 0; i--) arr.push(addDaysISO(today, -i));
    return arr;
  }, [today]);

  const streakSet = new Set(state.data_collections.seinfeld_streak_dates);
  const currentStreak = useMemo(() => {
    let c = 0;
    let d = today;
    while (streakSet.has(d)) {
      c++;
      d = addDaysISO(d, -1);
    }
    return c;
  }, [streakSet, today]);

  const missed2InARow =
    !streakSet.has(today) &&
    !streakSet.has(addDaysISO(today, -1)) &&
    !streakSet.has(addDaysISO(today, -2)) &&
    state.data_collections.seinfeld_streak_dates.some((d) => d < addDaysISO(today, -2));

  const toggleStreakDate = (iso: string) => {
    onUpdateState((st) => {
      const has = st.data_collections.seinfeld_streak_dates.includes(iso);
      return {
        ...st,
        data_collections: {
          ...st.data_collections,
          seinfeld_streak_dates: has
            ? st.data_collections.seinfeld_streak_dates.filter((d) => d !== iso)
            : [...st.data_collections.seinfeld_streak_dates, iso],
        },
      };
    });
  };

  const addMonkey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!monkeyText.trim()) return;
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        sticky_monkey_inbox: [{ id: uid('mk'), text: monkeyText.trim(), done: false, created_at: new Date().toISOString() }, ...st.data_collections.sticky_monkey_inbox],
      },
    }));
    setMonkeyText('');
  };

  const dmChecks = state.data_collections.checklists.digital_minimalism ?? {};
  const ladderChecks = state.data_collections.checklists.focus_ladder ?? {};
  const dmDoneCount = DIGITAL_MINIMALISM_4.filter((d) => dmChecks[String(d.level)]).length;
  const ladderDoneCount = FOCUS_LADDER_6.filter((f) => ladderChecks[String(f.level)]).length;
  const zanshinDoneCount = state.active_playbook.zanshin_ritual.filter((_, i) => zanshinChecked[i]).length;

  const toggleChecklist = (group: string, id: string) => {
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        checklists: {
          ...st.data_collections.checklists,
          [group]: { ...(st.data_collections.checklists[group] ?? {}), [id]: !(st.data_collections.checklists[group]?.[id]) },
        },
      },
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {!embedded ? (
            <h1 className="text-2xl font-bold text-heading tracking-tight">Trạm Tập trung & Time Blocking</h1>
          ) : (
            <h2 className="text-lg font-bold text-heading tracking-tight">Trạm Tập trung (Parkinson 20p / Kaizen 6p / Deep Work)</h2>
          )}
          <p className="text-sm text-muted mt-1">
            Single-task tuyệt đối · Hôm nay đã học sâu: <strong className="text-heading">{todayLoggedMin} phút</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            aria-pressed={distractionFree}
            onClick={() => setDistractionFree((v) => !v)}
            className={`text-xs min-h-[38px] ${distractionFree ? 'btn-primary' : 'btn-secondary'}`}
          >
            {distractionFree ? '✓ Đang bật: Không xao nhãng' : 'Chế độ Không xao nhãng'}
          </button>
          <button type="button" onClick={() => window.print()} className="btn-secondary text-xs min-h-[38px]">
            <IconPrinter className="w-4 h-4 text-muted" />
            In Visual Planner
          </button>
        </div>
      </header>

      {/* Primary Focus Studio (Centered single column in distraction-free mode) */}
      <section className={distractionFree ? 'max-w-2xl mx-auto space-y-4' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'}>
        {/* LEFT CENTERPIECE: Circular Focus Timer Card */}
        <div className={`${distractionFree ? '' : 'lg:col-span-7'} card p-6 space-y-5`}>
          {/* Mode Switcher Pills */}
          <div className="space-y-2 text-center">
            <div className="inline-flex flex-wrap justify-center gap-1 p-1 rounded-xl bg-subtle border border-rule">
              {(Object.keys(TIMER_CONFIG) as TimerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === m ? 'bg-card text-brand shadow-card' : 'text-body hover:text-heading'
                  }`}
                >
                  {TIMER_CONFIG[m].label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">{TIMER_CONFIG[mode].desc}</p>
          </div>

          {/* Circular Focus Ring SVG */}
          <div className="flex justify-center py-2">
            <div className="relative w-[224px] h-[224px] flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 220 220" aria-hidden="true">
                <defs>
                  <linearGradient id="mindos-focus-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={phase === 'work' ? '#4F46E5' : '#059669'} />
                    <stop offset="100%" stopColor={phase === 'work' ? '#6366F1' : '#10B981'} />
                  </linearGradient>
                </defs>
                <circle
                  cx="110"
                  cy="110"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="12"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="url(#mindos-focus-ring)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  style={{ transition: running ? 'stroke-dashoffset 0.25s linear' : 'stroke-dashoffset 0.35s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full mb-2 ${
                    phase === 'work' ? 'bg-brand-soft text-brand' : 'bg-ok-soft text-ok'
                  }`}
                >
                  {phase === 'work' ? 'Đang tập trung' : 'Giờ nghỉ hồi phục'}
                </span>
                <div className="text-5xl font-bold tabular-nums tracking-tight text-heading" aria-live="off">
                  {mm}:{ss}
                </div>
              </div>
            </div>
          </div>

          {/* Single-Task Input */}
          <div className="space-y-1.5">
            <label htmlFor="focus-task" className="label text-xs">
              Đầu việc siêu cụ thể cho phiên này
            </label>
            <input
              id="focus-task"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="VD: Giải trọn vẹn 3 câu tìm lỗi sai Chương Hàm số"
              className="input"
            />
            {timerErr && <p className="text-xs font-semibold text-bad">{timerErr}</p>}
          </div>

          {/* Primary Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {!running ? (
              <button type="button" onClick={startTimer} className="btn-hero px-7 min-h-[44px]">
                <IconPlay className="w-4 h-4" />
                Bắt đầu
              </button>
            ) : (
              <button type="button" onClick={() => setRunning(false)} className="btn-secondary px-7 min-h-[44px]">
                <IconPause className="w-4 h-4" />
                Tạm dừng
              </button>
            )}
            <button type="button" onClick={completeNow} className="btn-secondary text-xs min-h-[44px]">
              <IconCheck className="w-4 h-4 text-ok" />
              Ghi nhận xong
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(TIMER_CONFIG[mode].workMin * 60);
              }}
              className="btn-ghost text-xs min-h-[44px]"
            >
              <IconReset className="w-4 h-4" />
              Đặt lại
            </button>
          </div>

          {/* Zanshin Ritual Inline Toggle */}
          <div className="rounded-xl border border-rule bg-subtle overflow-hidden">
            <button
              type="button"
              aria-expanded={zanshinOpen}
              onClick={() => setZanshinOpen((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-heading hover:bg-card transition-colors cursor-pointer"
            >
              <span>Nghi thức Zanshin trước khi bấm chạy</span>
              <span className="inline-flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full ${zanshinDoneCount === state.active_playbook.zanshin_ritual.length && zanshinDoneCount > 0 ? 'bg-ok-soft text-ok' : 'bg-card text-muted border border-rule'}`}>
                  {zanshinDoneCount}/{state.active_playbook.zanshin_ritual.length}
                </span>
                <IconChevronDown className={`w-4 h-4 text-muted transition-transform ${zanshinOpen ? 'rotate-180 text-brand' : ''}`} />
              </span>
            </button>
            {zanshinOpen && (
              <div className="px-4 pb-4 pt-3 border-t border-rule bg-card space-y-2.5">
                <ul className="space-y-2 text-xs">
                  {state.active_playbook.zanshin_ritual.map((step, i) => (
                    <li key={i} className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer text-heading">
                        <input
                          type="checkbox"
                          checked={Boolean(zanshinChecked[i])}
                          onChange={() => setZanshinChecked((p) => ({ ...p, [i]: !p[i] }))}
                          className="accent-indigo-600"
                        />
                        <span className={zanshinChecked[i] ? 'line-through text-muted' : ''}>{step}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((st) => ({
                            ...st,
                            active_playbook: { ...st.active_playbook, zanshin_ritual: st.active_playbook.zanshin_ritual.filter((_, idx) => idx !== i) },
                          }))
                        }
                        className="text-muted hover:text-bad cursor-pointer"
                        aria-label="Xóa bước"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    value={newRitual}
                    onChange={(e) => setNewRitual(e.target.value)}
                    placeholder="Thêm bước nghi thức riêng..."
                    className="input text-xs min-h-[36px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRitual.trim()) return;
                      onUpdateState((st) => ({
                        ...st,
                        active_playbook: { ...st.active_playbook, zanshin_ritual: [...st.active_playbook.zanshin_ritual, newRitual.trim()] },
                      }));
                      setNewRitual('');
                    }}
                    className="btn-secondary text-xs min-h-[36px] px-3"
                  >
                    Thêm
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Galpin Hydration Cue + Persisted Water-Filter Cognitive Load */}
          <div className="pt-3 border-t border-rule space-y-3">
            {hydrationCue.ok && (
              <div className="flex items-center gap-2 text-xs rounded-xl bg-brand-soft px-3 py-2 text-heading">
                <IconDroplet className="w-4 h-4 text-brand shrink-0" />
                <span>
                  Nhắc nước Galpin ({hydrationCue.weightKg} kg): uống khoảng{' '}
                  <strong>{hydrationCue.mlPer20Min} ml</strong> mỗi 20 phút học sâu.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-heading">
                <span>Hiệu ứng Máy lọc nước (liên tục: {continuousMin + activeElapsedMin}p)</span>
                <span className="tabular-nums">{load.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    load.state === 'overflow' ? 'bg-bad' : load.state === 'filling' ? 'bg-warn' : 'bg-ok'
                  }`}
                  style={{ width: `${load.pct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={load.state === 'overflow' ? 'text-bad font-bold' : 'text-muted'}>{load.message}</span>
                {continuousMin > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((st) => ({
                        ...st,
                        environment_and_bio: {
                          ...st.environment_and_bio,
                          continuous_study_min: 0,
                          last_break_at: new Date().toISOString(),
                        },
                      }))
                    }
                    className="font-semibold text-brand hover:underline shrink-0 cursor-pointer"
                  >
                    Đã đi bộ 10p (xả lọc)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COMPANION PANEL: Hidden cleanly in distraction-free mode behind toggle */}
        {distractionFree ? (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => setDistractionFree(false)}
              className="btn-ghost text-xs min-h-[38px]"
            >
              Hiện công cụ phụ trợ (Hộp xả Con Khỉ, Interoception, Lịch...)
            </button>
          </div>
        ) : (
        <div className="lg:col-span-5 space-y-4">
          {/* Quick Sticky Monkey Inbox */}
          <div className="card p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-heading">Hộp "Xả Con Khỉ" (Sticky Note Inbox)</h2>
              <p className="text-xs text-muted mt-0.5">Việc vặt nảy ra? Ném vào đây rồi quay lại ngay.</p>
            </div>
            <form onSubmit={addMonkey} className="flex gap-2">
              <input
                value={monkeyText}
                onChange={(e) => setMonkeyText(e.target.value)}
                placeholder="Ghi nhanh ý nghĩ vặt..."
                className="input text-xs min-h-[38px]"
              />
              <button type="submit" className="btn-secondary text-xs min-h-[38px] px-3.5 shrink-0">
                Xả
              </button>
            </form>
            {state.data_collections.sticky_monkey_inbox.length > 0 && (
              <ul className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                {state.data_collections.sticky_monkey_inbox.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-1.5">
                    <label className="flex items-center gap-2 cursor-pointer text-heading min-w-0">
                      <input
                        type="checkbox"
                        checked={m.done}
                        onChange={() =>
                          onUpdateState((st) => ({
                            ...st,
                            data_collections: {
                              ...st.data_collections,
                              sticky_monkey_inbox: st.data_collections.sticky_monkey_inbox.map((x) =>
                                x.id === m.id ? { ...x, done: !x.done } : x,
                              ),
                            },
                          }))
                        }
                      />
                      <span className={`truncate ${m.done ? 'line-through text-muted' : ''}`}>{m.text}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((st) => ({
                          ...st,
                          data_collections: {
                            ...st.data_collections,
                            sticky_monkey_inbox: st.data_collections.sticky_monkey_inbox.filter((x) => x.id !== m.id),
                          },
                        }))
                      }
                      className="text-muted hover:text-bad cursor-pointer"
                      aria-label={`Xóa ${m.text}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Interoception Quick Tool */}
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-bold text-heading">Công cụ Interoception nhanh</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInteroMode(interoMode === 'calm' ? null : 'calm')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  interoMode === 'calm'
                    ? 'border-ok bg-ok-soft text-ok'
                    : 'border-rule bg-subtle text-body hover:text-heading'
                }`}
              >
                Giảm stress / Bình tĩnh
              </button>
              <button
                type="button"
                onClick={() => setInteroMode(interoMode === 'alert' ? null : 'alert')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  interoMode === 'alert'
                    ? 'border-warn bg-warn-soft text-warn'
                    : 'border-rule bg-subtle text-body hover:text-heading'
                }`}
              >
                Kích hoạt tỉnh táo trước giờ thi
              </button>
            </div>
            {interoMode && (() => {
              const phases = INTERO_PHASES[interoMode];
              const cur = phases[interoIdx] ?? phases[0];
              const pct = Math.min(100, Math.round(((cur.sec - interoSecLeft) / cur.sec) * 100));
              return (
                <div className={`${interoMode === 'calm' ? 'callout-ok' : 'callout-warn'} text-xs space-y-2`}>
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span aria-live="polite">{cur.label}</span>
                    <span className="tabular-nums text-sm">{interoSecLeft}s</span>
                  </div>
                  <div className="h-2 rounded-full bg-card overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${interoMode === 'calm' ? 'bg-ok' : 'bg-warn'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-body">
                    {interoMode === 'calm'
                      ? 'Thở ra dài hơn hít vào (4s–7s) kích hoạt phó giao cảm; nhìn xa giúp thư giãn mắt.'
                      : 'Hít sâu mạnh hơn thở ra + vận động 1 phút giúp tỉnh táo nhanh trước giờ thi.'}
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Collapsible Seinfeld 30-day & Loss Aversion */}
          <Accordion
            title="Chuỗi Seinfeld 30 ngày & Cam kết"
            badge={missed2InARow ? 'Lỡ 2 ngày (×2)' : `${currentStreak} ngày`}
            badgeTone={missed2InARow ? 'bad' : 'ok'}
          >
            <div className="space-y-4">
              {missed2InARow && (
                <div className="callout-bad text-xs font-semibold">
                  Cảnh báo: Bạn đã lỡ 2 ngày liên tiếp — hình phạt Loss Aversion kích hoạt gấp đôi (×2). Dùng Kaizen 6 phút để nối lại chuỗi!
                </div>
              )}
              <div className="grid grid-cols-6 gap-1.5">
                {streakDays.map((iso) => {
                  const done = streakSet.has(iso);
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => toggleStreakDate(iso)}
                      title={iso}
                      aria-label={`Ngày ${iso}${done ? ' (đã hoàn thành)' : ''}`}
                      className={`min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        done
                          ? 'bg-ok text-white border-ok'
                          : iso === today
                          ? 'border-brand text-brand bg-brand-soft'
                          : 'border-rule bg-subtle text-body hover:border-brand'
                      }`}
                    >
                      {iso.slice(8)}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-rule space-y-2.5 text-xs">
                <div className="font-bold text-heading">Hợp đồng cam kết Loss Aversion (Phạt ×2)</div>
                <input
                  value={pledgeText}
                  onChange={(e) => setPledgeText(e.target.value)}
                  placeholder="Cam kết Input KPI mỗi ngày..."
                  className="input text-xs min-h-[36px]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={pledgePartner}
                    onChange={(e) => setPledgePartner(e.target.value)}
                    placeholder="Bạn đồng hành giám sát"
                    className="input text-xs min-h-[36px]"
                  />
                  <input
                    value={pledgePenalty}
                    onChange={(e) => setPledgePenalty(e.target.value)}
                    placeholder="Hình phạt cụ thể"
                    className="input text-xs min-h-[36px]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateState((st) => ({
                        ...st,
                        active_playbook: {
                          ...st.active_playbook,
                          loss_aversion_pledge: pledgeText.trim(),
                          pledge_partner: pledgePartner.trim(),
                          pledge_penalty: pledgePenalty.trim(),
                        },
                      }));
                      setPledgeSavedMsg('Đã lưu hợp đồng cam kết.');
                    }}
                    className="btn-primary text-xs min-h-[36px] px-3"
                  >
                    Lưu hợp đồng cam kết
                  </button>
                  {pledgeSavedMsg && <span className="text-ok font-semibold">{pledgeSavedMsg}</span>}
                </div>
              </div>
            </div>
          </Accordion>

          {/* Collapsible Time Blocking & Sabbath */}
          <Accordion
            title="Lịch Time Blocking & Nhịp Sabbath"
            badge={`${blocks.length} khung giờ`}
            badgeTone="brand"
          >
            <div className="space-y-4">
              {blocks.length === 0 ? (
                <p className="text-xs text-muted">Chưa có khung giờ rảnh. Hãy bổ sung trong phần Khảo sát.</p>
              ) : (
                <div className="space-y-2">
                  {blocks.map((b) => (
                    <div key={b.id} className="rounded-xl bg-subtle border border-rule p-3 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold tabular-nums text-heading">{b.start}–{b.end}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            b.kind === 'deep'
                              ? 'bg-brand-soft text-brand'
                              : b.kind === 'micro'
                              ? 'bg-ok-soft text-ok'
                              : 'bg-card text-body border border-rule'
                          }`}
                        >
                          {b.goldenHour ? 'Giờ vàng' : b.modeHint}
                        </span>
                      </div>
                      <div className="font-medium text-heading">{b.activity}</div>
                      {b.overlapWarning && <div className="text-bad font-semibold">⚠ {b.overlapWarning}</div>}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-rule space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-heading">Nghỉ trước – Cày sau</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setWeekPickMode('sabbath')}
                      className={`px-2 py-1 rounded-lg font-semibold cursor-pointer ${weekPickMode === 'sabbath' ? 'bg-ok text-white' : 'bg-subtle text-body'}`}
                    >
                      Sabbath
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekPickMode('sprint')}
                      className={`px-2 py-1 rounded-lg font-semibold cursor-pointer ${weekPickMode === 'sprint' ? 'bg-brand text-white' : 'bg-subtle text-body'}`}
                    >
                      Sprint
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-xs">
                  {WEEKDAYS.map((w, idx) => {
                    const isSabbath = state.active_playbook.sabbath_day === idx;
                    const isSprint = state.active_playbook.sprint_days.includes(idx);
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          onUpdateState((st) => {
                            if (weekPickMode === 'sabbath') {
                              return {
                                ...st,
                                active_playbook: {
                                  ...st.active_playbook,
                                  sabbath_day: isSabbath ? null : idx,
                                  sprint_days: st.active_playbook.sprint_days.filter((d) => d !== idx),
                                },
                              };
                            }
                            if (isSabbath) return st;
                            const nextSprint = isSprint
                              ? st.active_playbook.sprint_days.filter((d) => d !== idx)
                              : [...st.active_playbook.sprint_days, idx].sort();
                            return { ...st, active_playbook: { ...st.active_playbook, sprint_days: nextSprint } };
                          })
                        }
                        className={`py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                          isSabbath
                            ? 'bg-ok text-white border-ok'
                            : isSprint
                            ? 'bg-brand text-white border-brand'
                            : 'border-rule bg-subtle text-body hover:border-brand'
                        }`}
                      >
                        {w}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Accordion>

          {/* Collapsible Digital Minimalism & 6-Level Ladder */}
          <Accordion
            title="Digital Minimalism & Lộ trình 6 Level"
            badge={`${dmDoneCount + ladderDoneCount}/${DIGITAL_MINIMALISM_4.length + FOCUS_LADDER_6.length}`}
            className="no-print"
          >
            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="font-bold text-heading">Digital Minimalism 4 cấp độ</div>
                {DIGITAL_MINIMALISM_4.map((d) => (
                  <label key={d.level} className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(dmChecks[String(d.level)])}
                      onChange={() => toggleChecklist('digital_minimalism', String(d.level))}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="text-heading">{d.title}:</strong>{' '}
                      <span className="text-body">{d.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="pt-3 border-t border-rule space-y-2">
                <div className="font-bold text-heading">Lộ trình 6 Level luyện tập trung</div>
                {FOCUS_LADDER_6.map((f) => (
                  <label key={f.level} className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(ladderChecks[String(f.level)])}
                      onChange={() => toggleChecklist('focus_ladder', String(f.level))}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="text-heading">{f.title}:</strong>{' '}
                      <span className="text-body">{f.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </Accordion>
        </div>
        )}
      </section>
    </div>
  );
}
