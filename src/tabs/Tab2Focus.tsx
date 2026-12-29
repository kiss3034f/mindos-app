// Tab 2 — Trạm Tập trung & Time Blocking
// Includes: Auto Time Blocks, Print Visual Planner, Zanshin Ritual, 3-Mode Focus Timer,
// Water-Filter Cognitive Load, Interoception (Calm / Alert), Sticky Monkey Inbox,
// Seinfeld 30-day Grid + Loss Aversion Pledge (x2 penalty), Sabbath-first Sprint, Digital Minimalism & 6-Level Ladder.
import React, { useEffect, useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import { buildTimeBlocks } from '../engine/schedule';
import { filterLoad } from '../engine/filter';
import { addDaysISO, todayISO, uid } from '../engine/time';
import { DIGITAL_MINIMALISM_4, FOCUS_LADDER_6 } from '../data/knowledge';

type TimerMode = 'parkinson20' | 'p30_5' | 'block50_10' | 'block90_20';

const TIMER_CONFIG: Record<TimerMode, { label: string; workMin: number; breakMin: number; desc: string }> = {
  parkinson20: { label: 'Parkinson 20p', workMin: 20, breakMin: 5, desc: 'Ép deadline ngắn — bắt buộc nhập 1 đầu việc siêu cụ thể.' },
  p30_5: { label: 'Hẹn giờ 30 / 5', workMin: 30, breakMin: 5, desc: 'Chống học giả vờ, giữ nhịp tỉnh táo.' },
  block50_10: { label: 'Block 50 / 10', workMin: 50, breakMin: 10, desc: 'Deep Work tỷ lệ làm/nghỉ ~80/20.' },
  block90_20: { label: 'Block 90 / 20', workMin: 90, breakMin: 20, desc: 'Khối siêu tập trung 1 chu kỳ BRAC (nghỉ sâu 20p sau đó).' },
};

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function Tab2Focus({
  state,
  onUpdateState,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
}) {
  const blocks = useMemo(() => buildTimeBlocks(state), [state]);
  const today = todayISO();

  // Zanshin Ritual
  const [zanshinChecked, setZanshinChecked] = useState<Record<number, boolean>>({});
  const [newRitual, setNewRitual] = useState('');

  // Timer
  const [mode, setMode] = useState<TimerMode>('parkinson20');
  const [taskInput, setTaskInput] = useState('');
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [secondsLeft, setSecondsLeft] = useState(TIMER_CONFIG.parkinson20.workMin * 60);
  const [continuousMin, setContinuousMin] = useState(0);
  const [timerErr, setTimerErr] = useState('');

  // Interoception
  const [interoMode, setInteroMode] = useState<'calm' | 'alert' | null>(null);
  const [interoStep, setInteroStep] = useState(0);

  // Sticky Monkey Inbox
  const [monkeyText, setMonkeyText] = useState('');

  // Loss Aversion Pledge
  const [pledgeText, setPledgeText] = useState(state.active_playbook.loss_aversion_pledge);
  const [pledgePartner, setPledgePartner] = useState(state.active_playbook.pledge_partner);
  const [pledgePenalty, setPledgePenalty] = useState(state.active_playbook.pledge_penalty);

  // Today total deep work minutes from logged sessions
  const todayLoggedMin = useMemo(() => {
    return state.data_collections.focus_sessions
      .filter((s) => s.started_at.slice(0, 10) === today)
      .reduce((acc, s) => acc + s.minutes, 0);
  }, [state.data_collections.focus_sessions, today]);

  const load = filterLoad(continuousMin, todayLoggedMin + Math.floor((TIMER_CONFIG[mode].workMin * 60 - secondsLeft) / 60));

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (phase === 'work') {
            const worked = TIMER_CONFIG[mode].workMin;
            setContinuousMin((c) => c + worked);
            onUpdateState((st) => ({
              ...st,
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
            return TIMER_CONFIG[mode].breakMin * 60;
          } else {
            setContinuousMin(0);
            setPhase('work');
            return TIMER_CONFIG[mode].workMin * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, mode, taskInput, today, onUpdateState]);

  // Interoception breathing pacer
  useEffect(() => {
    if (!interoMode) return;
    const id = window.setInterval(() => setInteroStep((s) => (s + 1) % 4), 2500);
    return () => window.clearInterval(id);
  }, [interoMode]);

  const switchMode = (m: TimerMode) => {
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
    setRunning(true);
  };

  const completeNow = () => {
    setRunning(false);
    const worked = Math.max(1, Math.round((TIMER_CONFIG[mode].workMin * 60 - secondsLeft) / 60) || TIMER_CONFIG[mode].workMin);
    setContinuousMin((c) => c + worked);
    onUpdateState((st) => ({
      ...st,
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
    }));
    setSecondsLeft(TIMER_CONFIG[mode].workMin * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  // Seinfeld 30-day grid (last 29 days + today)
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
    !streakSet.has(addDaysISO(today, -1)) && !streakSet.has(addDaysISO(today, -2)) && state.data_collections.seinfeld_streak_dates.length > 0;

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
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Trạm Tập trung & Time Blocking</h1>
          <p className="text-sm text-coal mt-1">Single-task tuyệt đối · Chống Switching Cost · Hôm nay đã học sâu: <strong>{todayLoggedMin} phút</strong></p>
        </div>
        <button type="button" onClick={() => window.print()} className="btn-secondary text-xs no-print">
          In Visual Planner dán bàn học
        </button>
      </header>

      {/* Auto Time Blocking + Sabbath Sin-wave */}
      <section className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-rule p-4 space-y-3">
          <h2 className="text-base font-bold">Lịch Time Blocking tự động (theo giờ vàng Attention)</h2>
          {blocks.length === 0 ? (
            <p className="text-sm text-coal">Chưa có khung giờ rảnh. Hãy bổ sung trong phần Khảo sát hoặc thêm lịch.</p>
          ) : (
            <div className="divide-y divide-rule border border-rule">
              {blocks.map((b) => (
                <div key={b.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums">{b.start}–{b.end}</span>
                    <span className={`tag ${b.kind === 'deep' ? 'border-cobalt text-cobalt bg-cobalt-soft' : b.kind === 'micro' ? 'border-ok text-ok bg-ok-soft' : ''}`}>
                      {b.goldenHour ? 'Giờ vàng' : b.modeHint}
                    </span>
                  </div>
                  <div className="font-medium text-ink">{b.activity}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sabbath-first Sin-wave planner */}
        <div className="border border-rule p-4 space-y-3">
          <h2 className="text-base font-bold">Nhịp hình sin: Nghỉ trước – Cày sau</h2>
          <p className="text-xs text-coal">Chọn 1 ngày <strong>Nghỉ tuyệt đối (Sabbath)</strong> trước, sau đó chọn ngày Sprint để tạo áp lực Parkinson lành mạnh và chống Burnout.</p>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {WEEKDAYS.map((w, idx) => {
              const isSabbath = state.active_playbook.sabbath_day === idx;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() =>
                    onUpdateState((st) => ({
                      ...st,
                      active_playbook: { ...st.active_playbook, sabbath_day: isSabbath ? null : idx },
                    }))
                  }
                  className={`py-2 border font-semibold cursor-pointer ${
                    isSabbath ? 'bg-ok text-paper border-ok' : 'border-rule hover:border-ink'
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-coal">
            {state.active_playbook.sabbath_day !== null
              ? `Ngày nghỉ tuyệt đối (Sabbath): ${WEEKDAYS[state.active_playbook.sabbath_day]}. Các ngày còn lại chạy Sprint theo Quân Domino.`
              : 'Chạm 1 ngày ở trên để khóa ngày nghỉ tuyệt đối.'}
          </p>
        </div>
      </section>

      {/* Zanshin Ritual + Focus Timer + Water Filter + Interoception */}
      <section className="grid lg:grid-cols-2 gap-6">
        {/* Focus Timer & Water Filter */}
        <div className="border-2 border-ink p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(TIMER_CONFIG) as TimerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  mode === m ? 'bg-ink text-paper border-ink' : 'border-rule text-coal hover:border-ink'
                }`}
              >
                {TIMER_CONFIG[m].label}
              </button>
            ))}
          </div>
          <p className="text-xs text-coal">{TIMER_CONFIG[mode].desc}</p>

          <div>
            <label htmlFor="focus-task" className="label text-xs">Đầu việc siêu cụ thể cho phiên này</label>
            <input
              id="focus-task"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="VD: Giải trọn vẹn 3 câu tìm lỗi sai Chương Hàm số"
              className="input text-sm"
            />
          </div>

          {timerErr && <p className="text-xs font-semibold text-bad">{timerErr}</p>}

          <div className="flex items-center justify-between py-2">
            <div>
              <div className="text-xs font-semibold text-coal">{phase === 'work' ? 'Đang tập trung' : 'Giờ nghỉ hồi phục'}</div>
              <div className="text-5xl font-bold tabular-nums tracking-tight">{mm}:{ss}</div>
            </div>
            <div className="flex flex-col gap-2">
              {!running ? (
                <button type="button" onClick={startTimer} className="btn-primary">Bắt đầu</button>
              ) : (
                <button type="button" onClick={() => setRunning(false)} className="btn-secondary">Tạm dừng</button>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={completeNow} className="btn-ghost text-xs min-h-[36px] px-2.5 py-1">Ghi nhận xong</button>
                <button type="button" onClick={() => { setRunning(false); setSecondsLeft(TIMER_CONFIG[mode].workMin * 60); }} className="btn-ghost text-xs min-h-[36px] px-2.5 py-1">Đặt lại</button>
              </div>
            </div>
          </div>

          {/* Water-Filter Cognitive Load */}
          <div className="border-t border-rule pt-3 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span>Hiệu ứng Máy lọc nước (tải nhận thức liên tục: {continuousMin}p)</span>
              <span>{load.pct}%</span>
            </div>
            <div className="h-2.5 bg-mist border border-rule">
              <div
                className={`h-full ${load.state === 'overflow' ? 'bg-bad' : load.state === 'filling' ? 'bg-warn' : 'bg-ok'}`}
                style={{ width: `${load.pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={load.state === 'overflow' ? 'text-bad font-bold' : 'text-coal'}>{load.message}</span>
              {continuousMin > 0 && (
                <button type="button" onClick={() => setContinuousMin(0)} className="underline text-cobalt shrink-0 cursor-pointer">
                  Đã đi bộ 10p (xả lọc)
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Zanshin + Interoception + Sticky Monkey */}
        <div className="space-y-4">
          {/* Zanshin Ritual */}
          <div className="border border-rule p-4 space-y-2.5">
            <h2 className="text-base font-bold">Nghi thức Zanshin (3 bước vào bàn học)</h2>
            <ul className="space-y-1.5 text-sm">
              {state.active_playbook.zanshin_ritual.map((step, i) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(zanshinChecked[i])}
                      onChange={() => setZanshinChecked((p) => ({ ...p, [i]: !p[i] }))}
                    />
                    <span className={zanshinChecked[i] ? 'line-through text-coal' : ''}>{step}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((st) => ({
                        ...st,
                        active_playbook: { ...st.active_playbook, zanshin_ritual: st.active_playbook.zanshin_ritual.filter((_, idx) => idx !== i) },
                      }))
                    }
                    className="text-xs text-coal hover:text-bad"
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
                className="btn-ghost text-xs min-h-[36px] px-3"
              >
                Thêm
              </button>
            </div>
          </div>

          {/* Interoception Quick Tool */}
          <div className="border border-rule p-4 space-y-2">
            <h2 className="text-base font-bold">Công cụ Interoception nhanh</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setInteroMode(interoMode === 'calm' ? null : 'calm')}
                className={`btn-secondary text-xs min-h-[36px] px-3 ${interoMode === 'calm' ? 'bg-cobalt-soft border-cobalt' : ''}`}
              >
                Giảm stress / Bình tĩnh
              </button>
              <button
                type="button"
                onClick={() => setInteroMode(interoMode === 'alert' ? null : 'alert')}
                className={`btn-secondary text-xs min-h-[36px] px-3 ${interoMode === 'alert' ? 'bg-warn-soft border-warn' : ''}`}
              >
                Kích hoạt tỉnh táo trước giờ thi
              </button>
            </div>
            {interoMode === 'calm' && (
              <div className="callout-ok text-xs space-y-1">
                <div className="font-bold">Nhịp hiện tại: {['Hít vào nhẹ (4s)', 'Thở ra dài, chậm (6–8s)', 'Thở ra hết, thả lỏng vai', 'Mở rộng tầm nhìn ngoại vi — nhìn xa ra cửa sổ'][interoStep]}</div>
                <p>Thở ra dài hơn hít vào kích hoạt phó giao cảm; mở rộng tầm nhìn ngoại vi giảm căng thẳng thị giác.</p>
              </div>
            )}
            {interoMode === 'alert' && (
              <div className="callout-warn text-xs space-y-1">
                <div className="font-bold">Nhịp hiện tại: {['Hít sâu mạnh bằng mũi', 'Thở ra ngắn có kiểm soát', 'Đứng dậy nhảy tại chỗ / squat 15 cái', 'Uống 1 ngụm nước mát & vào bàn ngay'][interoStep]}</div>
                <p>Hít mạnh hơn thở ra + vận động 1 phút đẩy adrenaline nhẹ giúp tỉnh táo trước giờ thi/học.</p>
              </div>
            )}
          </div>

          {/* Sticky Monkey Inbox */}
          <div className="border border-rule p-4 space-y-2.5">
            <h2 className="text-base font-bold">Hộp "Xả Con Khỉ" (Sticky Note Inbox)</h2>
            <p className="text-xs text-coal">Việc vặt nảy ra giữa giờ học? Ném vào đây rồi quay lại việc chính ngay, xử lý cuối ngày.</p>
            <form onSubmit={addMonkey} className="flex gap-2">
              <input value={monkeyText} onChange={(e) => setMonkeyText(e.target.value)} placeholder="Ghi nhanh ý nghĩ vặt..." className="input text-xs min-h-[36px]" />
              <button type="submit" className="btn-secondary text-xs min-h-[36px] px-3">Xả</button>
            </form>
            <ul className="space-y-1 max-h-32 overflow-y-auto text-xs">
              {state.data_collections.sticky_monkey_inbox.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 bg-mist px-2 py-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={m.done}
                      onChange={() =>
                        onUpdateState((st) => ({
                          ...st,
                          data_collections: {
                            ...st.data_collections,
                            sticky_monkey_inbox: st.data_collections.sticky_monkey_inbox.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)),
                          },
                        }))
                      }
                    />
                    <span className={m.done ? 'line-through text-coal' : ''}>{m.text}</span>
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
                    className="text-coal hover:text-bad"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Seinfeld 30-day Streak + Loss Aversion Pledge */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="border border-rule p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Chuỗi Seinfeld 30 ngày</h2>
            <span className="tag font-bold text-ink">Chuỗi hiện tại: {currentStreak} ngày</span>
          </div>
          <p className="text-xs text-coal">Chạm vào ngày để đánh dấu đã đạt Input KPI. Mốc quan trọng: vượt 5 ngày đầu và vượt vùng chững (Plateau).</p>
          {missed2InARow && (
            <div className="callout-bad text-xs font-semibold">
              Cảnh báo: Bạn đã lỡ 2 ngày liên tiếp — theo Hợp đồng Loss Aversion, hình phạt được kích hoạt gấp đôi (x2). Hãy dùng ngay Kaizen 6 phút hôm nay để nối lại chuỗi!
            </div>
          )}
          <div className="grid grid-cols-10 gap-1.5">
            {streakDays.map((iso) => {
              const done = streakSet.has(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => toggleStreakDate(iso)}
                  title={iso}
                  className={`h-9 text-xs font-semibold border cursor-pointer ${
                    done ? 'bg-ink text-paper border-ink' : iso === today ? 'border-cobalt text-cobalt bg-cobalt-soft' : 'border-rule text-coal hover:border-ink'
                  }`}
                >
                  {iso.slice(8)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border border-rule p-4 space-y-3">
          <h2 className="text-base font-bold">Hợp đồng cam kết Loss Aversion (Phạt x2 nếu lỡ 2 ngày)</h2>
          <div className="space-y-2 text-sm">
            <div>
              <label className="label text-xs">Cam kết Input KPI mỗi ngày</label>
              <input value={pledgeText} onChange={(e) => setPledgeText(e.target.value)} placeholder="VD: Mỗi ngày ít nhất 2 phiên Parkinson 20p trước 22h" className="input text-xs" />
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <div>
                <label className="label text-xs">Bạn đồng hành giám sát (Peer Pressure)</label>
                <input value={pledgePartner} onChange={(e) => setPledgePartner(e.target.value)} placeholder="Tên bạn học / anh chị" className="input text-xs" />
              </div>
              <div>
                <label className="label text-xs">Hình phạt cụ thể (lỡ 2 ngày liên tiếp → x2)</label>
                <input value={pledgePenalty} onChange={(e) => setPledgePenalty(e.target.value)} placeholder="VD: Chuyển 50k vào quỹ chung / hít đất 50 cái" className="input text-xs" />
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateState((st) => ({
                  ...st,
                  active_playbook: {
                    ...st.active_playbook,
                    loss_aversion_pledge: pledgeText.trim(),
                    pledge_partner: pledgePartner.trim(),
                    pledge_penalty: pledgePenalty.trim(),
                  },
                }))
              }
              className="btn-primary text-xs min-h-[36px] px-3"
            >
              Lưu hợp đồng cam kết
            </button>
          </div>
        </div>
      </section>

      {/* Digital Minimalism 4 Levels + 6-Level Focus Ladder */}
      <section className="grid md:grid-cols-2 gap-6 no-print">
        <div className="border border-rule p-4 space-y-2.5">
          <h2 className="text-base font-bold">Digital Minimalism 4 cấp độ</h2>
          {DIGITAL_MINIMALISM_4.map((d) => (
            <label key={d.level} className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input type="checkbox" checked={Boolean(dmChecks[String(d.level)])} onChange={() => toggleChecklist('digital_minimalism', String(d.level))} className="mt-0.5" />
              <span>
                <strong className="text-ink">{d.title}:</strong> <span className="text-coal">{d.desc}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="border border-rule p-4 space-y-2.5">
          <h2 className="text-base font-bold">Lộ trình 6 Level luyện tập trung</h2>
          {FOCUS_LADDER_6.map((f) => (
            <label key={f.level} className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input type="checkbox" checked={Boolean(ladderChecks[String(f.level)])} onChange={() => toggleChecklist('focus_ladder', String(f.level))} className="mt-0.5" />
              <span>
                <strong className="text-ink">{f.title}:</strong> <span className="text-coal">{f.desc}</span>
              </span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
