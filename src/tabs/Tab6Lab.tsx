// Tab 6 — Tối ưu Phần cứng & Tâm lý (Bio-Mind Lab) — Segmented Sub-Tab Bar + Progressive Disclosure.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MindState } from '../state/schema';
import { bedtimesForWake, circadianShiftPlan, siestaPlan, wakeTimesForBed } from '../engine/sleep';
import { galpin } from '../engine/water';
import { opportunityCost } from '../engine/opportunity';
import { detectBiases } from '../engine/biases';
import { BIASES } from '../data/biases';
import {
  EVENING_5_STEPS,
  EXERCISE_5_LEVELS,
  GLUCOSE_6_TIPS,
  MENTAL_EXERCISES_7,
  MORNING_5_STEPS,
  NUTRITION_FACTS_TIPS,
  PARETO_10_PRINCIPLES,
  SLEEP_AVOID_5,
  SLEEP_DO_6,
  SUGAR_CUT_5,
} from '../data/knowledge';
import { todayISO, uid } from '../engine/time';
import { Accordion, HealthSafetyNotice, SegmentedTabs } from '../components/Common';
import { IconBed, IconDroplet, IconPause, IconPlay, IconReset, IconSparkles } from '../components/Icons';

export type LabSection = 'sleep' | 'nutrition' | 'exercise' | 'biases' | 'opportunity' | 'pareto';

const LAB_ITEMS: readonly { id: LabSection; label: string }[] = [
  { id: 'sleep', label: 'Giấc ngủ 90p & Siesta' },
  { id: 'nutrition', label: 'Nước Galpin & Glucose' },
  { id: 'exercise', label: 'Vận động & Tinh thần' },
  { id: 'biases', label: 'Quét 13 Bẫy tâm lý' },
  { id: 'opportunity', label: 'Chi phí cơ hội & Hình dung' },
  { id: 'pareto', label: 'Wizard 20/80 & Do Thái' },
];

const VIZ_RADIUS = 56;
const VIZ_CIRCUMFERENCE = 2 * Math.PI * VIZ_RADIUS;

export function Tab6Lab({
  state,
  onUpdateState,
  initialSection,
  launchNonce = 0,
  embedded = false,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  initialSection?: LabSection;
  launchNonce?: number;
  embedded?: boolean;
}) {
  const [sec, setSec] = useState<LabSection>(initialSection ?? 'sleep');
  const today = todayISO();

  useEffect(() => {
    if (initialSection) setSec(initialSection);
  }, [initialSection, launchNonce]);

  // Sleep calculators
  const [sleepDir, setSleepDir] = useState<'wake' | 'bed'>('wake');
  const [targetTime, setTargetTime] = useState(state.environment_and_bio.wake_time || '06:00');
  const [siestaStart, setSiestaStart] = useState('12:30');
  const [siestaMin, setSiestaMin] = useState(26);
  const [shiftCurBed, setShiftCurBed] = useState('01:00');
  const [shiftTargetWake, setShiftTargetWake] = useState('06:00');

  // Galpin water
  const [weightKg, setWeightKg] = useState(state.environment_and_bio.weight_kg || 55);
  useEffect(() => {
    if (state.environment_and_bio.weight_kg >= 25 && state.environment_and_bio.weight_kg <= 250) {
      setWeightKg(state.environment_and_bio.weight_kg);
    }
  }, [state.environment_and_bio.weight_kg]);

  // Opportunity cost + Skill debt + Screen time log
  const [wastedHrs, setWastedHrs] = useState(state.environment_and_bio.screen_time_hours || 2);
  const [monthlyIncome, setMonthlyIncome] = useState(20_000_000);
  const [age, setAge] = useState(state.profile.age_band === '13-15' ? 14 : state.profile.age_band === '16-17' ? 17 : 20);
  const [lifeExp, setLifeExp] = useState(75);
  const [debtSkill, setDebtSkill] = useState('');
  const [debtDir, setDebtDir] = useState<'compound' | 'debt'>('compound');
  const [debtMin, setDebtMin] = useState(30);
  const [todayScreenHrs, setTodayScreenHrs] = useState(state.environment_and_bio.screen_time_hours || 2);

  // 13 Biases detox
  const [openDetox, setOpenDetox] = useState<string | null>(null);
  const [detoxDraft, setDetoxDraft] = useState<Record<string, string[]>>({});
  const [detoxSavedMsg, setDetoxSavedMsg] = useState('');
  const [paretoMsg, setParetoMsg] = useState('');

  // 2-min Visualization timer
  const [vizRunning, setVizRunning] = useState(false);
  const [vizSec, setVizSec] = useState(120);
  const vizEndRef = useRef<number | null>(null);

  const isTeenOrThpt =
    state.profile.age_band === '13-15' || state.profile.age_band === '16-17' || state.profile.track === 'THPT_TLH';

  useEffect(() => {
    if (!vizRunning) {
      vizEndRef.current = null;
      return;
    }
    if (vizEndRef.current === null) {
      vizEndRef.current = Date.now() + vizSec * 1000;
    }
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil(((vizEndRef.current ?? Date.now()) - Date.now()) / 1000));
      if (remaining <= 0) {
        vizEndRef.current = null;
        setVizRunning(false);
        setVizSec(0);
        onUpdateState((st) => ({
          ...st,
          data_collections: {
            ...st.data_collections,
            visualization_log: [new Date().toISOString(), ...st.data_collections.visualization_log].slice(0, 60),
          },
        }));
      } else {
        setVizSec(remaining);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [vizRunning, onUpdateState]);

  const sleepOptions = useMemo(() => {
    try {
      return sleepDir === 'wake' ? bedtimesForWake(targetTime) : wakeTimesForBed(targetTime);
    } catch {
      return [];
    }
  }, [sleepDir, targetTime]);

  const siesta = useMemo(() => {
    try {
      return siestaPlan(siestaStart, siestaMin);
    } catch {
      return null;
    }
  }, [siestaStart, siestaMin]);

  const shiftDays = useMemo(() => {
    try {
      return circadianShiftPlan({ currentBed: shiftCurBed, targetWake: shiftTargetWake });
    } catch {
      return [];
    }
  }, [shiftCurBed, shiftTargetWake]);

  const water = useMemo(() => galpin(weightKg), [weightKg]);
  const opp = useMemo(
    () => opportunityCost({ hoursWastedPerDay: wastedHrs, targetMonthlyIncome: monthlyIncome, age, lifeExpectancy: lifeExp }),
    [wastedHrs, monthlyIncome, age, lifeExp],
  );

  const toggleDailyCheck = (group: string, id: string) => {
    const key = `${group}_${today}`;
    onUpdateState((st) => ({
      ...st,
      data_collections: {
        ...st.data_collections,
        checklists: {
          ...st.data_collections.checklists,
          [key]: { ...(st.data_collections.checklists[key] ?? {}), [id]: !(st.data_collections.checklists[key]?.[id]) },
        },
      },
    }));
  };
  const getDailyChecks = (group: string) => state.data_collections.checklists[`${group}_${today}`] ?? {};

  const sleepDoCount = SLEEP_DO_6.filter((i) => getDailyChecks('sleep_do')[i.id]).length;
  const sleepAvoidCount = SLEEP_AVOID_5.filter((i) => getDailyChecks('sleep_avoid')[i.id]).length;
  const eveningCount = EVENING_5_STEPS.filter((_, i) => getDailyChecks('evening5')[String(i)]).length;
  const morningCount = MORNING_5_STEPS.filter((_, i) => getDailyChecks('morning5')[String(i)]).length;

  const totalSessions = state.data_collections.focus_sessions.length + state.data_collections.seinfeld_streak_dates.length;
  const trajectoryPct = Math.min(100, Math.round((totalSessions / 30) * 100));
  const vizDashOffset = VIZ_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, vizSec / 120)));

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        {!embedded && (
          <div>
            <h1 className="text-2xl font-bold text-heading tracking-tight">Tối ưu Phần cứng & Tâm lý (Bio-Mind Lab)</h1>
            <p className="text-sm text-muted mt-1">
              Chọn đúng 1 công cụ tập trung: Sinh học (Tầng 1) · Bẫy tâm lý (Tầng 2) · Chiến lược 20/80 & Do Thái (Tầng 3).
            </p>
          </div>
        )}

        <SegmentedTabs
          items={LAB_ITEMS}
          value={sec}
          onChange={setSec}
          ariaLabel="Công cụ Bio-Mind Lab"
        />
      </header>

      {/* 1. SLEEP 90m + SIESTA */}
      {sec === 'sleep' && (
        <section className="space-y-5">
          <HealthSafetyNotice />
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-ok-soft text-ok flex items-center justify-center">
                  <IconBed className="w-4 h-4" />
                </span>
                <h2 className="text-base font-bold text-heading">Chu kỳ ngủ 90 phút (+15p vào giấc)</h2>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="label text-xs">Chế độ tính</label>
                  <select value={sleepDir} onChange={(e) => setSleepDir(e.target.value as 'wake' | 'bed')} className="input">
                    <option value="wake">Muốn thức dậy lúc → Tính giờ ngủ</option>
                    <option value="bed">Đi ngủ lúc → Tính giờ dậy</option>
                  </select>
                </div>
                <div>
                  <label className="label text-xs">Giờ mốc</label>
                  <input type="time" value={targetTime} onChange={(e) => setTargetTime(e.target.value)} className="input" />
                </div>
              </div>
              <div className="space-y-2">
                {sleepOptions.map((o) => {
                  const hm = 'bedtime' in o ? o.bedtime : o.wake;
                  return (
                    <div
                      key={o.cycles}
                      className={`p-3.5 rounded-xl border space-y-1 text-sm ${
                        o.recommended
                          ? 'border-ok bg-ok-soft'
                          : o.requiresSiesta && isTeenOrThpt
                          ? 'border-warn bg-warn-soft'
                          : 'border-rule bg-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <strong className="text-base tabular-nums text-heading">{hm}</strong>{' '}
                          <span className="text-xs text-body">({o.cycles} chu kỳ = {o.sleepHours}h)</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-card border border-rule text-[11px] font-semibold text-heading">
                          {o.recommended ? 'Khuyến nghị mặc định' : o.requiresSiesta ? 'Kèm Siesta 26p' : 'Phục hồi sâu'}
                        </span>
                      </div>
                      {o.requiresSiesta && isTeenOrThpt && (
                        <div className="text-xs text-warn font-medium">
                          Lưu ý lứa tuổi THPT / học thuộc nặng: ưu tiên 5 chu kỳ (7.5h). Chỉ dùng 6h + Siesta khi tạm thời thiếu giờ.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card p-5 space-y-4">
              <h2 className="text-base font-bold text-heading">Tùy chọn Siesta (15–30p, tối ưu 26p)</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Bắt đầu chợp mắt</label>
                  <input type="time" value={siestaStart} onChange={(e) => setSiestaStart(e.target.value)} className="input" />
                </div>
                <div>
                  <label className="label text-xs">Thời lượng (phút)</label>
                  <input type="number" min={5} max={90} value={siestaMin} onChange={(e) => setSiestaMin(Number(e.target.value))} className="input" />
                </div>
              </div>
              {siesta && (
                <div className="space-y-2 text-sm">
                  <div className="p-3.5 rounded-xl bg-brand-soft border border-rule text-heading">
                    Đặt báo thức lúc <strong className="tabular-nums text-lg text-brand">{siesta.end}</strong> ({siesta.minutes} phút).
                  </div>
                  {siesta.warnings.map((w, i) => (
                    <div key={i} className="callout-warn text-xs">{w}</div>
                  ))}
                </div>
              )}

              <Accordion title="Lộ trình chỉnh nhịp sinh học 5 ngày" className="shadow-none rounded-xl">
                <div className="space-y-3 text-xs">
                  <p className="text-body">Cố định giờ dậy sớm trước theo bội số 90 phút, kéo giờ ngủ theo sau.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label text-xs">Giờ ngủ hiện tại</label>
                      <input type="time" value={shiftCurBed} onChange={(e) => setShiftCurBed(e.target.value)} className="input text-xs min-h-[36px]" />
                    </div>
                    <div>
                      <label className="label text-xs">Giờ dậy mục tiêu</label>
                      <input type="time" value={shiftTargetWake} onChange={(e) => setShiftTargetWake(e.target.value)} className="input text-xs min-h-[36px]" />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 text-center">
                    {shiftDays.map((d) => (
                      <div key={d.day} className="rounded-lg border border-rule p-2 bg-subtle">
                        <div className="font-bold text-heading">N{d.day}</div>
                        <div className="tabular-nums text-heading">{d.bed}</div>
                        <div className="text-muted">→ {d.wake}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </Accordion>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Accordion title="Checklist 6 điều NÊN làm & 5 điều TRÁNH" badge={`${sleepDoCount + sleepAvoidCount}/11`} badgeTone="ok">
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="font-bold text-ok">6 điều NÊN làm</div>
                  {SLEEP_DO_6.map((item) => (
                    <label key={item.id} className="flex items-start gap-2 cursor-pointer text-heading">
                      <input type="checkbox" checked={Boolean(getDailyChecks('sleep_do')[item.id])} onChange={() => toggleDailyCheck('sleep_do', item.id)} className="mt-0.5" />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <div className="pt-3 border-t border-rule space-y-2">
                  <div className="font-bold text-bad">5 điều TRÁNH</div>
                  {SLEEP_AVOID_5.map((item) => (
                    <label key={item.id} className="flex items-start gap-2 cursor-pointer text-heading">
                      <input type="checkbox" checked={Boolean(getDailyChecks('sleep_avoid')[item.id])} onChange={() => toggleDailyCheck('sleep_avoid', item.id)} className="mt-0.5" />
                      <span>Đã tránh: {item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </Accordion>

            <Accordion title="Nghi thức Tối (5 bước) & Sáng (5 bước)" badge={`${eveningCount + morningCount}/10`} badgeTone="brand">
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="font-bold text-heading">5 bước Dễ ngủ (Tối)</div>
                  {EVENING_5_STEPS.map((s, i) => (
                    <label key={i} className="flex items-start gap-2 cursor-pointer text-heading">
                      <input type="checkbox" checked={Boolean(getDailyChecks('evening5')[String(i)])} onChange={() => toggleDailyCheck('evening5', String(i))} className="mt-0.5" />
                      <span>{i + 1}. {s}</span>
                    </label>
                  ))}
                </div>
                <div className="pt-3 border-t border-rule space-y-2">
                  <div className="font-bold text-heading">5 bước Dậy sảng khoái (Sáng)</div>
                  {MORNING_5_STEPS.map((s, i) => (
                    <label key={i} className="flex items-start gap-2 cursor-pointer text-heading">
                      <input type="checkbox" checked={Boolean(getDailyChecks('morning5')[String(i)])} onChange={() => toggleDailyCheck('morning5', String(i))} className="mt-0.5" />
                      <span>{i + 1}. {s}</span>
                    </label>
                  ))}
                </div>
              </div>
            </Accordion>
          </div>
        </section>
      )}

      {/* 2. GALPIN WATER + GLUCOSE */}
      {sec === 'nutrition' && (
        <section className="space-y-5">
          <HealthSafetyNotice />
          <div className="grid md:grid-cols-2 gap-6">
            <div className="card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
                  <IconDroplet className="w-4 h-4" />
                </span>
                <h2 className="text-base font-bold text-heading">Máy tính Nước Galpin (2 × W ml / 20p)</h2>
              </div>
              <div>
                <label className="label text-xs">Cân nặng của bạn (kg)</label>
                <input
                  type="number"
                  min={25}
                  max={250}
                  value={weightKg}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setWeightKg(v);
                    if (v >= 25 && v <= 250) {
                      onUpdateState((st) => ({
                        ...st,
                        environment_and_bio: { ...st.environment_and_bio, weight_kg: v },
                      }));
                    }
                  }}
                  className="input w-40"
                />
              </div>
              {water.ok ? (
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl border border-rule p-3 bg-brand-soft">
                    <div className="text-xl font-bold tabular-nums text-brand">{water.mlPer20Min} ml</div>
                    <div className="text-[11px] text-body">mỗi 20p học</div>
                  </div>
                  <div className="rounded-xl border border-rule p-3 bg-subtle">
                    <div className="text-xl font-bold tabular-nums text-heading">{water.mlPerHourStudy} ml</div>
                    <div className="text-[11px] text-body">mỗi giờ học</div>
                  </div>
                  <div className="rounded-xl border border-rule p-3 bg-ok-soft">
                    <div className="text-xl font-bold tabular-nums text-ok">{(water.dailyTargetMl / 1000).toFixed(2)} L</div>
                    <div className="text-[11px] text-body">{water.glassesOf250} ly/ngày</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-semibold text-bad">{water.error}</p>
              )}
            </div>

            <div className="card p-5 space-y-3 text-xs">
              <h2 className="text-base font-bold text-heading">Checklist 6 mẹo hạ đỉnh đường huyết tới 75%</h2>
              <div className="space-y-2.5">
                {GLUCOSE_6_TIPS.map((t) => (
                  <label key={t.id} className="flex items-start gap-2.5 cursor-pointer text-heading">
                    <input type="checkbox" checked={Boolean(getDailyChecks('glucose')[t.id])} onChange={() => toggleDailyCheck('glucose', t.id)} className="mt-0.5" />
                    <span>{t.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Accordion title="Đọc nhanh Nutrition Facts (Cảnh báo đường ẩn)">
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-body">
                {NUTRITION_FACTS_TIPS.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </Accordion>
            <Accordion title="5 mẹo cắt đường & Siêu thực phẩm não">
              <ol className="list-decimal pl-5 space-y-1.5 text-xs text-body">
                {SUGAR_CUT_5.map((t, i) => <li key={i}>{t}</li>)}
              </ol>
            </Accordion>
          </div>
        </section>
      )}

      {/* 3. EXERCISE + 7 MENTAL EXERCISES */}
      {sec === 'exercise' && (
        <section className="grid md:grid-cols-2 gap-6">
          <div className="card p-5 space-y-3">
            <h2 className="text-base font-bold text-heading">5 cấp độ vận động nâng cấp não bộ</h2>
            <ol className="space-y-2.5 text-xs">
              {EXERCISE_5_LEVELS.map((e) => (
                <li key={e.level} className="rounded-xl border-l-4 border-l-ok bg-subtle p-3">
                  <strong className="text-heading">Cấp {e.level} · {e.title}:</strong>{' '}
                  <span className="text-body">{e.desc}</span>
                </li>
              ))}
            </ol>
            <div className="callout-ok text-xs">
              <strong>Vận động 20/80:</strong> Cardio ngoài trời + 3 bài Strength tại nhà (Hít đất/Plank, Squat, Xà đơn) + đi bộ 10p khi não bão hòa.
            </div>
          </div>

          <div className="card p-5 space-y-3 text-xs">
            <h2 className="text-base font-bold text-heading">7 bài tập tinh thần định kỳ (hôm nay)</h2>
            <div className="space-y-2.5">
              {MENTAL_EXERCISES_7.map((m) => (
                <label key={m.id} className="flex items-start gap-2.5 cursor-pointer text-heading p-2 rounded-lg hover:bg-subtle transition-colors">
                  <input type="checkbox" checked={Boolean(getDailyChecks('mental')[m.id])} onChange={() => toggleDailyCheck('mental', m.id)} className="mt-0.5" />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. 13 COGNITIVE BIASES SCANNER */}
      {sec === 'biases' && (
        <section className="space-y-5">
          <div className="callout-warn text-xs">
            <strong>Bộ Quét 13 Bẫy Tâm Lý (Hệ thống 1 vs 2):</strong> Kéo thanh trượt (1–5). Điểm ≥ 4 tự động cập nhật vào Hồ sơ và gắn cảnh báo màu hổ phách.
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {BIASES.map((b) => {
              const score = state.data_collections.bias_scan[b.id] ?? 2;
              const isOpen = openDetox === b.id;
              return (
                <article
                  key={b.id}
                  className={`card p-4 space-y-2.5 text-xs transition-colors ${
                    score >= 4 ? 'border-warn bg-warn-soft' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-heading">#{b.n} {b.name}</div>
                    <span className={`px-2 py-0.5 rounded-full font-bold tabular-nums ${score >= 4 ? 'bg-card text-warn border border-warn' : 'bg-subtle text-body'}`}>
                      {score}/5
                    </span>
                  </div>
                  <p className="text-body line-clamp-2">{b.system1}</p>
                  <p className="italic text-heading">"{b.statement}"</p>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={score}
                    aria-label={`Mức độ bẫy ${b.name}`}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateState((st) => {
                        const nextState: MindState = {
                          ...st,
                          data_collections: {
                            ...st.data_collections,
                            bias_scan: { ...st.data_collections.bias_scan, [b.id]: val },
                          },
                        };
                        const detected_biases = detectBiases(nextState).map((x) => x.id);
                        return { ...nextState, calibration: { ...nextState.calibration, detected_biases } };
                      });
                    }}
                    className="w-full accent-amber-600"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-muted">Cơ sở: {b.science}</span>
                    <button
                      type="button"
                      onClick={() => { setOpenDetox(isOpen ? null : b.id); setDetoxSavedMsg(''); }}
                      className="btn-secondary text-xs min-h-[34px] px-3 py-1"
                    >
                      {isOpen ? 'Đóng' : `Giải độc: ${b.detox.slice(0, 26)}`}
                    </button>
                  </div>
                  {isOpen && (() => {
                    const draft = detoxDraft[b.id] ?? [];
                    const setField = (idx: number, val: string) =>
                      setDetoxDraft((p) => {
                        const next = [...(p[b.id] ?? [])];
                        next[idx] = val;
                        return { ...p, [b.id]: next };
                      });
                    const saveDetox = (kind: '5whys' | 'reframe' | 'sunk_cost' | 'note', answers: string[]) => {
                      if (!answers.some((a) => a.trim().length > 0)) return;
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: {
                          ...st.data_collections,
                          detox_journal: [
                            { id: uid('dx'), bias_id: b.id, kind, answers: answers.map((a) => a.trim()), created_at: new Date().toISOString() },
                            ...st.data_collections.detox_journal,
                          ].slice(0, 50),
                        },
                      }));
                      setDetoxDraft((p) => ({ ...p, [b.id]: [] }));
                      setDetoxSavedMsg(`Đã lưu nhật ký giải độc cho bẫy "${b.name}".`);
                    };

                    return (
                      <div className="bg-card rounded-xl border border-rule border-l-4 border-l-brand p-3.5 space-y-2.5 text-heading">
                        <div className="font-bold">{b.detox}</div>
                        <p className="text-body">{b.detoxAction}</p>

                        {b.id === 'herd' && b.prompts && (
                          <div className="space-y-2 pt-1">
                            {b.prompts.map((pr, idx) => (
                              <div key={idx}>
                                <label className="block font-semibold text-xs mb-1">{idx + 1}. {pr}</label>
                                <input
                                  value={draft[idx] ?? ''}
                                  onChange={(e) => setField(idx, e.target.value)}
                                  placeholder={`Trả lời lần ${idx + 1}...`}
                                  className="input text-xs min-h-[36px] py-1"
                                />
                              </div>
                            ))}
                            <button type="button" onClick={() => saveDetox('5whys', draft)} className="btn-primary text-xs min-h-[36px] px-3 py-1">
                              Lưu nhật ký 5 lần "Tại sao?"
                            </button>
                          </div>
                        )}

                        {b.id === 'framing' && (
                          <div className="space-y-2 pt-1">
                            <input
                              value={draft[0] ?? ''}
                              onChange={(e) => setField(0, e.target.value)}
                              placeholder='Câu đóng khung cũ (VD: Mình dốt Toán hình)...'
                              className="input text-xs min-h-[36px] py-1"
                            />
                            <input
                              value={draft[1] ?? ''}
                              onChange={(e) => setField(1, e.target.value)}
                              placeholder='Tái đóng khung: "Mình chưa giỏi... nhưng đang..."'
                              className="input text-xs min-h-[36px] py-1"
                            />
                            <input
                              value={draft[2] ?? ''}
                              onChange={(e) => setField(2, e.target.value)}
                              placeholder='Phá mỏ neo: Làm sao đạt mục tiêu 1 năm trong 3 tháng?'
                              className="input text-xs min-h-[36px] py-1"
                            />
                            <button type="button" onClick={() => saveDetox('reframe', draft)} className="btn-primary text-xs min-h-[36px] px-3 py-1">
                              Lưu bài tập Tái đóng khung
                            </button>
                          </div>
                        )}

                        {b.id === 'sunk' && (
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap gap-2 items-center">
                              <span className="font-semibold">Bắt đầu lại hôm nay, bạn có chọn cách cũ không?</span>
                              <button type="button" onClick={() => setField(0, 'Không — nên cắt lỗ ngay')} className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${draft[0]?.startsWith('Không') ? 'border-bad bg-bad-soft text-bad font-bold' : 'border-rule'}`}>Không</button>
                              <button type="button" onClick={() => setField(0, 'Có — vẫn hiệu quả')} className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${draft[0]?.startsWith('Có') ? 'border-ok bg-ok-soft text-ok font-bold' : 'border-rule'}`}>Có</button>
                            </div>
                            <input
                              value={draft[1] ?? ''}
                              onChange={(e) => setField(1, e.target.value)}
                              placeholder="Hành động cắt lỗ / chuyển nguồn tốt hơn..."
                              className="input text-xs min-h-[36px] py-1"
                            />
                            <button type="button" onClick={() => saveDetox('sunk_cost', draft)} className="btn-primary text-xs min-h-[36px] px-3 py-1">
                              Lưu quyết định cắt lỗ
                            </button>
                          </div>
                        )}

                        {b.id !== 'herd' && b.id !== 'framing' && b.id !== 'sunk' && (
                          <div className="space-y-2 pt-1">
                            <input
                              value={draft[0] ?? ''}
                              onChange={(e) => setField(0, e.target.value)}
                              placeholder="1 hành động cắt bẫy ngay hôm nay..."
                              className="input text-xs min-h-[36px] py-1"
                            />
                            <button type="button" onClick={() => saveDetox('note', draft)} className="btn-primary text-xs min-h-[36px] px-3 py-1">
                              Lưu nhật ký giải độc
                            </button>
                          </div>
                        )}

                        {detoxSavedMsg && <p className="text-ok font-semibold">{detoxSavedMsg}</p>}
                      </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>

          <Accordion title="Nhật ký giải độc gần nhất" badge={`${state.data_collections.detox_journal.length} mục`} badgeTone="brand">
            {state.data_collections.detox_journal.length === 0 ? (
              <p className="text-xs text-muted">Chưa có ghi chép giải độc nào. Bấm "Giải độc" ở bất kỳ bẫy nào phía trên.</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {state.data_collections.detox_journal.slice(0, 8).map((j) => (
                  <li key={j.id} className="bg-subtle rounded-xl p-3 border-l-4 border-l-brand">
                    <div className="font-bold text-heading">
                      {BIASES.find((x) => x.id === j.bias_id)?.name ?? j.bias_id} · {new Date(j.created_at).toLocaleDateString('vi-VN')}
                    </div>
                    <div className="text-body mt-0.5">{j.answers.filter(Boolean).join(' → ')}</div>
                  </li>
                ))}
              </ul>
            )}
          </Accordion>
        </section>
      )}

      {/* 5. OPPORTUNITY COST + SCREEN TIME + TRAJECTORY + 2-MIN VISUALIZATION */}
      {sec === 'opportunity' && (
        <section className="space-y-5">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-4">
              <h2 className="text-base font-bold text-heading">Máy tính Chi phí cơ hội</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Giờ lãng phí / ngày</label>
                  <input type="number" min={0.5} max={16} step={0.5} value={wastedHrs} onChange={(e) => setWastedHrs(Number(e.target.value))} className="input" />
                </div>
                <div>
                  <label className="label text-xs">Thu nhập mục tiêu / tháng</label>
                  <input type="number" min={0} step={1000000} value={monthlyIncome} onChange={(e) => setMonthlyIncome(Number(e.target.value))} className="input" />
                </div>
                <div>
                  <label className="label text-xs">Tuổi hiện tại</label>
                  <input type="number" min={10} max={90} value={age} onChange={(e) => setAge(Number(e.target.value))} className="input" />
                </div>
                <div>
                  <label className="label text-xs">Tuổi thọ dự kiến</label>
                  <input type="number" min={40} max={110} value={lifeExp} onChange={(e) => setLifeExp(Number(e.target.value))} className="input" />
                </div>
              </div>
              {opp.ok ? (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-rule p-3 bg-subtle">
                    <div className="text-base font-bold tabular-nums text-heading">{opp.yearlyCost.toLocaleString('vi-VN')} đ/năm</div>
                    <div className="text-muted mt-0.5">{opp.hoursPerYear} giờ/năm · {opp.hourlyValue.toLocaleString('vi-VN')} đ/giờ</div>
                  </div>
                  <div className="rounded-xl border border-bad p-3 bg-bad-soft">
                    <div className="text-base font-bold tabular-nums text-bad">{opp.wakingWeeksLostLifetime} tuần tỉnh táo</div>
                    <div className="text-body mt-0.5">({opp.wakingSharePct}% giờ thức còn lại)</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-bad font-semibold">{opp.error}</p>
              )}
            </div>

            {/* 2-Min Visualization with circular SVG ring */}
            <div className="card p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-heading">Hình dung Visualization 2 phút</h2>
                <p className="text-xs text-muted mt-0.5">Nhắm mắt hình dung rõ kịch bản Được / Mất sau đây.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <textarea
                  rows={2}
                  value={state.data_collections.visualization_gain}
                  onChange={(e) =>
                    onUpdateState((st) => ({
                      ...st,
                      data_collections: { ...st.data_collections, visualization_gain: e.target.value },
                    }))
                  }
                  placeholder="ĐƯỢC gì nếu kiên trì đủ 90 ngày?"
                  className="input text-xs"
                />
                <textarea
                  rows={2}
                  value={state.data_collections.visualization_loss}
                  onChange={(e) =>
                    onUpdateState((st) => ({
                      ...st,
                      data_collections: { ...st.data_collections, visualization_loss: e.target.value },
                    }))
                  }
                  placeholder="MẤT gì nếu trì hoãn thêm 1 năm?"
                  className="input text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132" aria-hidden="true">
                    <circle cx="66" cy="66" r={VIZ_RADIUS} fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
                    <circle
                      cx="66"
                      cy="66"
                      r={VIZ_RADIUS}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={VIZ_CIRCUMFERENCE}
                      strokeDashoffset={vizDashOffset}
                      style={{ transition: vizRunning ? 'stroke-dashoffset 0.25s linear' : 'stroke-dashoffset 0.35s ease' }}
                    />
                  </svg>
                  <span className="absolute text-2xl font-bold tabular-nums text-heading">
                    {String(Math.floor(vizSec / 60)).padStart(2, '0')}:{String(vizSec % 60).padStart(2, '0')}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setVizRunning((v) => !v)} className="btn-primary text-xs min-h-[38px] px-3.5">
                      {vizRunning ? <><IconPause className="w-3.5 h-3.5" /> Tạm dừng</> : <><IconPlay className="w-3.5 h-3.5" /> Bắt đầu 2 phút</>}
                    </button>
                    <button type="button" onClick={() => { setVizRunning(false); setVizSec(120); }} className="btn-ghost text-xs min-h-[38px] px-2.5">
                      <IconReset className="w-3.5 h-3.5" /> Đặt lại
                    </button>
                  </div>
                  <p className="text-xs text-muted">Đã thực hành: <strong className="text-heading">{state.data_collections.visualization_log.length}</strong> lần.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-heading">Nhật ký Dopamine / Screen Time (7 ngày)</h2>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={16}
                  step={0.5}
                  value={todayScreenHrs}
                  onChange={(e) => setTodayScreenHrs(Number(e.target.value))}
                  className="input text-xs w-20 min-h-[36px]"
                  aria-label="Số giờ Screen Time hôm nay"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState((st) => {
                      const others = st.data_collections.screen_time_log.filter((x) => x.date !== today);
                      return {
                        ...st,
                        environment_and_bio: { ...st.environment_and_bio, screen_time_hours: todayScreenHrs },
                        data_collections: {
                          ...st.data_collections,
                          screen_time_log: [...others, { date: today, hours: todayScreenHrs }].sort((a, b) => a.date.localeCompare(b.date)).slice(-7),
                        },
                      };
                    })
                  }
                  className="btn-secondary text-xs min-h-[36px] px-3 py-1"
                >
                  Ghi hôm nay ({todayScreenHrs}h)
                </button>
              </div>
            </div>
            {state.data_collections.screen_time_log.length === 0 ? (
              <p className="text-xs text-muted">Chưa có dữ liệu theo dõi. Ghi số giờ clip ngắn hôm nay để theo dõi.</p>
            ) : (
              <div className="grid grid-cols-7 gap-2 items-end h-28 pt-3 border-t border-rule text-center text-xs">
                {state.data_collections.screen_time_log.slice(-7).map((entry) => {
                  const barPct = Math.min(100, Math.round((entry.hours / 8) * 100));
                  return (
                    <div key={entry.date} className="flex flex-col items-center justify-end h-full gap-1">
                      <span className="font-semibold tabular-nums text-heading">{entry.hours}h</span>
                      <div className="w-full max-w-[36px] rounded-t-lg bg-subtle flex-1 flex items-end overflow-hidden">
                        <div className={`w-full rounded-t-lg ${entry.hours >= 3 ? 'bg-bad' : entry.hours >= 1.5 ? 'bg-warn' : 'bg-ok'}`} style={{ height: `${Math.max(10, barPct)}%` }} />
                      </div>
                      <span className="text-muted">{entry.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-base font-bold text-heading">Quỹ đạo "Lượng đổi thành Chất"</h2>
              <p className="text-xs text-muted">Đẩy qua ngưỡng 30 phiên tích lũy để vượt vùng chững (Plateau).</p>
              <div className="flex justify-between text-xs font-semibold text-heading">
                <span>{totalSessions}/30 phiên tích lũy</span>
                <span className="tabular-nums">{trajectoryPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-subtle overflow-hidden">
                <div className={`h-full rounded-full ${trajectoryPct >= 80 ? 'bg-ok' : trajectoryPct >= 40 ? 'bg-brand' : 'bg-warn'}`} style={{ width: `${trajectoryPct}%` }} />
              </div>
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-base font-bold text-heading">Bảng Trả nợ kỹ năng</h2>
              <div className="flex flex-wrap gap-2">
                <input value={debtSkill} onChange={(e) => setDebtSkill(e.target.value)} placeholder="Kỹ năng / Thói quen" className="input text-xs flex-1 min-w-[140px] min-h-[36px]" />
                <select value={debtDir} onChange={(e) => setDebtDir(e.target.value as 'compound' | 'debt')} className="input text-xs w-auto min-h-[36px]">
                  <option value="compound">Lãi kép (+)</option>
                  <option value="debt">Nợ kỹ năng (-)</option>
                </select>
                <input type="number" min={5} max={240} value={debtMin} onChange={(e) => setDebtMin(Number(e.target.value))} className="input text-xs w-20 min-h-[36px]" />
                <button
                  type="button"
                  onClick={() => {
                    if (!debtSkill.trim()) return;
                    onUpdateState((st) => ({
                      ...st,
                      data_collections: {
                        ...st.data_collections,
                        skill_debt: [{ id: uid('sd'), skill: debtSkill.trim(), direction: debtDir, minutes_per_day: debtMin, created_at: new Date().toISOString() }, ...st.data_collections.skill_debt],
                      },
                    }));
                    setDebtSkill('');
                  }}
                  className="btn-secondary text-xs min-h-[36px] px-3"
                >
                  Thêm
                </button>
              </div>
              {state.data_collections.skill_debt.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {state.data_collections.skill_debt.map((s) => (
                    <li key={s.id} className={`flex justify-between px-3 py-2 rounded-xl border-l-4 ${s.direction === 'compound' ? 'border-l-ok bg-ok-soft' : 'border-l-bad bg-bad-soft'}`}>
                      <span className="text-heading"><strong>{s.skill}</strong> ({s.minutes_per_day}p/ngày)</span>
                      <span className="font-semibold text-heading">{s.direction === 'compound' ? 'Lãi kép' : 'Lỗ kép'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 6. PARETO 10 PRINCIPLES WIZARD + JEWISH AMPLIFIERS */}
      {sec === 'pareto' && (
        <section className="space-y-5">
          <div className="card p-5 border-t-4 border-t-violet-ui space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-violet-ui-soft text-violet-ui flex items-center justify-center">
                <IconSparkles className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-heading">Bộ khuếch đại Tư duy Do Thái</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-4 text-xs">
              {[
                ['prophetic', '1. Trí tưởng tượng Tiên tri', 'Kéo giãn mục tiêu gấp 3–10 lần để ép não thoát tư duy nhỏ lẻ:'],
                ['survivor', '2. Trí thông minh Kẻ sống sót', 'Nhiệm vụ thoát vùng an toàn tuần này:'],
                ['imitation', '3. Bắt chước sáng tạo', 'Mô hình top đầu → điểm yếu của họ → cải tiến riêng của bạn:'],
              ].map(([key, title, desc]) => (
                <div key={key} className="space-y-1.5">
                  <label className="font-bold text-heading block">{title}</label>
                  <p className="text-muted">{desc}</p>
                  <textarea
                    rows={3}
                    value={state.data_collections.jewish_lab[key] ?? ''}
                    onChange={(e) =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: {
                          ...st.data_collections,
                          jewish_lab: { ...st.data_collections.jewish_lab, [key]: e.target.value },
                        },
                      }))
                    }
                    className="input text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-heading">Wizard 10 Nguyên tắc Pareto 20/80</h2>
                <p className="text-xs text-muted mt-0.5">Cắt 80% việc râu ria, dồn sức cho Quân Domino hiện tại.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const pw = state.data_collections.pareto_wizard;
                  const parts = [pw.p1, pw.p5, pw.p10].map((x) => (x ?? '').trim()).filter(Boolean);
                  if (parts.length === 0) {
                    setParetoMsg('Hãy điền ít nhất nguyên tắc #1, #5 hoặc #10 trước khi tổng hợp.');
                    return;
                  }
                  const summary = `20/80 Domino: ${parts.join(' · ')}`.slice(0, 140);
                  onUpdateState((st) => ({
                    ...st,
                    active_playbook: { ...st.active_playbook, domino_goal: summary },
                  }));
                  setParetoMsg(`Đã cập nhật Quân Domino: "${summary}"`);
                }}
                className="btn-primary text-xs min-h-[38px] px-3.5"
              >
                Tổng hợp 20/80 → Cập nhật Quân Domino
              </button>
            </div>
            {paretoMsg && <p className="text-xs font-semibold text-ok">{paretoMsg}</p>}
            <div className="grid md:grid-cols-2 gap-3 text-xs">
              {PARETO_10_PRINCIPLES.map((p) => (
                <div key={p.id} className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1.5">
                  <label className="font-bold text-heading block">#{p.n} {p.name}</label>
                  <p className="text-muted">{p.prompt}</p>
                  <input
                    value={state.data_collections.pareto_wizard[p.id] ?? ''}
                    onChange={(e) =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: {
                          ...st.data_collections,
                          pareto_wizard: { ...st.data_collections.pareto_wizard, [p.id]: e.target.value },
                        },
                      }))
                    }
                    placeholder="Ghi ngắn phương án 20/80 của bạn..."
                    className="input text-xs min-h-[36px] bg-card"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
