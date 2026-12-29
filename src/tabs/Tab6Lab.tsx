// Tab 6 — Tối ưu Phần cứng & Tâm lý (Bio-Mind Lab)
// Tier 1: 90-min Sleep + Siesta + 5-day Shift + 6 Do/5 Avoid + Evening/Morning 5; Galpin Water + 6 Glucose + Sugar/Nutrition; Exercise 5 levels + 7 Mental.
// Tier 2: 13 Cognitive Bias Scanner + Detox; Opportunity Cost + Skill Debt + Quantity→Quality bar; 2-min Visualization + Gain/Loss amplifier.
// Tier 3: 10 Pareto 20/80 Wizard + Jewish Amplifiers (Prophetic / Survivor / Creative Imitation).
import { useEffect, useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import { bedtimesForWake, circadianShiftPlan, siestaPlan, wakeTimesForBed } from '../engine/sleep';
import { galpin } from '../engine/water';
import { opportunityCost } from '../engine/opportunity';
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
import { HealthSafetyNotice } from '../components/Common';

type LabSection = 'sleep' | 'nutrition' | 'exercise' | 'biases' | 'opportunity' | 'pareto';

export function Tab6Lab({
  state,
  onUpdateState,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
}) {
  const [sec, setSec] = useState<LabSection>('sleep');
  const today = todayISO();

  // Sleep calculators
  const [sleepDir, setSleepDir] = useState<'wake' | 'bed'>('wake');
  const [targetTime, setTargetTime] = useState(state.environment_and_bio.wake_time || '06:00');
  const [siestaStart, setSiestaStart] = useState('12:30');
  const [siestaMin, setSiestaMin] = useState(26);
  const [shiftCurBed, setShiftCurBed] = useState('01:00');
  const [shiftTargetWake, setShiftTargetWake] = useState('06:00');

  // Galpin water
  const [weightKg, setWeightKg] = useState(state.environment_and_bio.weight_kg || 55);

  // Opportunity cost + Skill debt
  const [wastedHrs, setWastedHrs] = useState(state.environment_and_bio.screen_time_hours || 2);
  const [monthlyIncome, setMonthlyIncome] = useState(20_000_000);
  const [age, setAge] = useState(state.profile.age_band === '13-15' ? 14 : state.profile.age_band === '16-17' ? 17 : 20);
  const [lifeExp, setLifeExp] = useState(75);
  const [debtSkill, setDebtSkill] = useState('');
  const [debtDir, setDebtDir] = useState<'compound' | 'debt'>('compound');
  const [debtMin, setDebtMin] = useState(30);

  // 13 Biases detox open
  const [openDetox, setOpenDetox] = useState<string | null>(null);

  // 2-min Visualization timer
  const [vizRunning, setVizRunning] = useState(false);
  const [vizSec, setVizSec] = useState(120);
  const [gainText, setGainText] = useState('');
  const [lossText, setLossText] = useState('');

  useEffect(() => {
    if (!vizRunning) return;
    const id = window.setInterval(() => {
      setVizSec((s) => {
        if (s <= 1) {
          setVizRunning(false);
          onUpdateState((st) => ({
            ...st,
            data_collections: {
              ...st.data_collections,
              visualization_log: [new Date().toISOString(), ...st.data_collections.visualization_log].slice(0, 60),
            },
          }));
          return 0;
        }
        return s - 1;
      });
    }, 1000);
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

  // Quantity → Quality trajectory bar (based on total focus sessions + streak days)
  const totalSessions = state.data_collections.focus_sessions.length + state.data_collections.seinfeld_streak_dates.length;
  const trajectoryPct = Math.min(100, Math.round((totalSessions / 30) * 100));

  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4 space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tối ưu Phần cứng & Tâm lý (Bio-Mind Lab)</h1>
          <p className="text-sm text-coal mt-1">Tầng 1 (50% Tự học · 30% Vận động · 20% Dinh dưỡng) · Tầng 2 (13 Bẫy tâm lý & Chi phí cơ hội) · Tầng 3 (10 Nguyên tắc 20/80 & Tư duy Do Thái).</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['sleep', 'Giấc ngủ 90p & Siesta'],
              ['nutrition', 'Nước Galpin & Glucose'],
              ['exercise', 'Vận động & Tinh thần'],
              ['biases', 'Quét 13 Bẫy tâm lý'],
              ['opportunity', 'Chi phí cơ hội & Hình dung'],
              ['pareto', 'Wizard 20/80 & Do Thái'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSec(id)}
              className={`px-3 py-2 text-xs font-semibold border cursor-pointer ${
                sec === id ? 'bg-ink text-paper border-ink' : 'border-rule text-coal hover:border-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* 1. SLEEP 90m + SIESTA + 5-DAY SHIFT */}
      {sec === 'sleep' && (
        <section className="space-y-6">
          <HealthSafetyNotice />
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="border border-rule p-4 space-y-3">
              <h2 className="text-base font-bold">Máy tính Chu kỳ ngủ 90 phút (+15p vào giấc)</h2>
              <div className="flex flex-wrap gap-2 items-end">
                <div>
                  <label className="label text-xs">Chế độ tính</label>
                  <select value={sleepDir} onChange={(e) => setSleepDir(e.target.value as 'wake' | 'bed')} className="input text-sm">
                    <option value="wake">Tôi muốn thức dậy lúc → Tính giờ đi ngủ</option>
                    <option value="bed">Tôi đi ngủ lúc → Tính giờ thức dậy</option>
                  </select>
                </div>
                <div>
                  <label className="label text-xs">Giờ mốc</label>
                  <input type="time" value={targetTime} onChange={(e) => setTargetTime(e.target.value)} className="input text-sm" />
                </div>
              </div>
              <div className="space-y-2">
                {sleepOptions.map((o) => {
                  const hm = 'bedtime' in o ? o.bedtime : o.wake;
                  return (
                    <div
                      key={o.cycles}
                      className={`p-3 border flex items-center justify-between text-sm ${
                        o.recommended ? 'border-ok bg-ok-soft' : 'border-rule'
                      }`}
                    >
                      <div>
                        <strong className="text-base tabular-nums">{hm}</strong>{' '}
                        <span className="text-xs text-coal">({o.cycles} chu kỳ = {o.sleepHours}h ngủ)</span>
                      </div>
                      <span className="tag text-xs">
                        {o.recommended ? 'Khuyến nghị mặc định' : o.requiresSiesta ? 'Cần kèm Siesta 26p' : 'Phục hồi sâu'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-rule p-4 space-y-3">
              <h2 className="text-base font-bold">Tùy chọn Siesta (15–30p, tối ưu 26p, khung 12h–14h)</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Bắt đầu chợp mắt</label>
                  <input type="time" value={siestaStart} onChange={(e) => setSiestaStart(e.target.value)} className="input text-sm" />
                </div>
                <div>
                  <label className="label text-xs">Thời lượng (phút, ≤ 45p)</label>
                  <input type="number" min={5} max={90} value={siestaMin} onChange={(e) => setSiestaMin(Number(e.target.value))} className="input text-sm" />
                </div>
              </div>
              {siesta && (
                <div className="space-y-2 text-sm">
                  <div className="p-3 bg-mist border border-rule">
                    Đặt báo thức lúc <strong className="tabular-nums text-base">{siesta.end}</strong> ({siesta.minutes} phút).
                  </div>
                  {siesta.warnings.map((w, i) => (
                    <div key={i} className="callout-warn text-xs">{w}</div>
                  ))}
                </div>
              )}

              <div className="border-t border-rule pt-3 space-y-2">
                <h3 className="text-sm font-bold">Lộ trình chỉnh nhịp sinh học 5 ngày</h3>
                <p className="text-xs text-coal">Nguyên tắc: cố định giờ dậy sớm trước theo bội số 90 phút, kéo giờ ngủ theo sau.</p>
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
                <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                  {shiftDays.map((d) => (
                    <div key={d.day} className="border border-rule p-1.5 bg-mist">
                      <div className="font-bold">N{d.day}</div>
                      <div className="tabular-nums">{d.bed}</div>
                      <div className="text-coal">→ {d.wake}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 text-xs">
            <div className="border border-rule p-4 space-y-2">
              <h3 className="text-sm font-bold text-ok">Checklist 6 điều NÊN làm</h3>
              {SLEEP_DO_6.map((item) => (
                <label key={item.id} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(getDailyChecks('sleep_do')[item.id])} onChange={() => toggleDailyCheck('sleep_do', item.id)} className="mt-0.5" />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
            <div className="border border-rule p-4 space-y-2">
              <h3 className="text-sm font-bold text-bad">Bộ cảnh báo 5 điều TRÁNH</h3>
              {SLEEP_AVOID_5.map((item) => (
                <label key={item.id} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(getDailyChecks('sleep_avoid')[item.id])} onChange={() => toggleDailyCheck('sleep_avoid', item.id)} className="mt-0.5" />
                  <span>Đã tránh: {item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 text-xs">
            <div className="border border-rule p-4 space-y-1.5">
              <h3 className="text-sm font-bold">Nghi thức 5 bước Dễ ngủ (Tối)</h3>
              <ol className="list-decimal pl-5 space-y-1">{EVENING_5_STEPS.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </div>
            <div className="border border-rule p-4 space-y-1.5">
              <h3 className="text-sm font-bold">Nghi thức 5 bước Dậy sảng khoái (Sáng)</h3>
              <ol className="list-decimal pl-5 space-y-1">{MORNING_5_STEPS.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </div>
          </div>
        </section>
      )}

      {/* 2. GALPIN WATER + GLUCOSE */}
      {sec === 'nutrition' && (
        <section className="space-y-6">
          <HealthSafetyNotice />
          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-rule p-4 space-y-3">
              <h2 className="text-base font-bold">Máy tính Nước Galpin (2 × W ml mỗi 20 phút học sâu)</h2>
              <div>
                <label className="label text-xs">Cân nặng của bạn (kg)</label>
                <input type="number" min={25} max={250} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="input w-40" />
              </div>
              {water.ok ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="border border-rule p-2.5 bg-cobalt-soft">
                    <div className="text-xl font-bold tabular-nums">{water.mlPer20Min} ml</div>
                    <div className="text-xs text-coal">mỗi 20 phút học</div>
                  </div>
                  <div className="border border-rule p-2.5 bg-mist">
                    <div className="text-xl font-bold tabular-nums">{water.mlPerHourStudy} ml</div>
                    <div className="text-xs text-coal">mỗi giờ học sâu</div>
                  </div>
                  <div className="border border-rule p-2.5 bg-ok-soft">
                    <div className="text-xl font-bold tabular-nums">{(water.dailyTargetMl / 1000).toFixed(2)} L</div>
                    <div className="text-xs text-coal">mục tiêu ngày ({water.glassesOf250} ly)</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-semibold text-bad">{water.error}</p>
              )}
            </div>

            <div className="border border-rule p-4 space-y-2 text-xs">
              <h2 className="text-base font-bold">Checklist 6 mẹo hạ đỉnh đường huyết tới 75%</h2>
              {GLUCOSE_6_TIPS.map((t) => (
                <label key={t.id} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(getDailyChecks('glucose')[t.id])} onChange={() => toggleDailyCheck('glucose', t.id)} className="mt-0.5" />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 text-xs">
            <div className="border border-rule p-4 space-y-1.5">
              <h3 className="text-sm font-bold">Đọc nhanh Nutrition Facts (Cảnh báo đường ẩn)</h3>
              <ul className="list-disc pl-5 space-y-1">{NUTRITION_FACTS_TIPS.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </div>
            <div className="border border-rule p-4 space-y-1.5">
              <h3 className="text-sm font-bold">5 mẹo cắt đường & Siêu thực phẩm não</h3>
              <ol className="list-decimal pl-5 space-y-1">{SUGAR_CUT_5.map((t, i) => <li key={i}>{t}</li>)}</ol>
            </div>
          </div>
        </section>
      )}

      {/* 3. EXERCISE + 7 MENTAL EXERCISES */}
      {sec === 'exercise' && (
        <section className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-rule p-4 space-y-2.5">
              <h2 className="text-base font-bold">5 cấp độ vận động nâng cấp não bộ</h2>
              <ol className="space-y-2 text-xs">
                {EXERCISE_5_LEVELS.map((e) => (
                  <li key={e.level} className="border-l-4 border-cobalt pl-2.5">
                    <strong className="text-ink">Cấp {e.level} · {e.title}:</strong> <span className="text-coal">{e.desc}</span>
                  </li>
                ))}
              </ol>
              <div className="callout text-xs mt-3">
                <strong>Vận động 20/80:</strong> Cardio (chạy bộ/đi bộ ngoài trời, đạp xe, bơi — theo dõi nhịp tim nghỉ) + 3 bài Strength tại nhà (Hít đất/Plank, Squat, Hít xà đơn) + giãn cơ mỗi 30–45p + <strong>đi bộ 10 phút ngay khi não bão hòa</strong>.
              </div>
            </div>

            <div className="border border-rule p-4 space-y-2 text-xs">
              <h2 className="text-base font-bold">7 bài tập tinh thần định kỳ (hôm nay)</h2>
              {MENTAL_EXERCISES_7.map((m) => (
                <label key={m.id} className="flex items-start gap-2 cursor-pointer">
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
        <section className="space-y-4">
          <div className="callout text-xs">
            <strong>Bộ Quét 13 Bẫy Tâm Lý (Hệ thống 1 vs Hệ thống 2):</strong> Chấm mức độ bạn hay mắc (1 = hiếm khi, 5 = rất thường xuyên). Điểm ≥ 4 tự động cập nhật vào Hồ sơ. Bấm <em>"Giải độc"</em> để làm bài tập cắt bẫy ngay.
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {BIASES.map((b) => {
              const score = state.data_collections.bias_scan[b.id] ?? 2;
              const isOpen = openDetox === b.id;
              return (
                <article key={b.id} className={`border p-4 space-y-2 text-xs ${score >= 4 ? 'border-warn bg-warn-soft/30' : 'border-rule'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-ink">#{b.n} {b.name}</div>
                    <span className="tag font-semibold">{score}/5</span>
                  </div>
                  <p className="text-coal">{b.system1}</p>
                  <p className="italic text-ink">"{b.statement}"</p>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={score}
                    aria-label={`Mức độ bẫy ${b.name}`}
                    onChange={(e) =>
                      onUpdateState((st) => ({
                        ...st,
                        data_collections: {
                          ...st.data_collections,
                          bias_scan: { ...st.data_collections.bias_scan, [b.id]: Number(e.target.value) },
                        },
                      }))
                    }
                    className="w-full"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-coal">Cơ sở: {b.science}</span>
                    <button
                      type="button"
                      onClick={() => setOpenDetox(isOpen ? null : b.id)}
                      className="btn-secondary text-xs min-h-[32px] px-2.5 py-1"
                    >
                      {isOpen ? 'Đóng' : `Giải độc: ${b.detox.slice(0, 26)}`}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="bg-paper border-l-4 border-cobalt p-2.5 space-y-1 text-ink">
                      <div className="font-bold">{b.detox}</div>
                      <p>{b.detoxAction}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. OPPORTUNITY COST + SKILL DEBT + TRAJECTORY + 2-MIN VISUALIZATION */}
      {sec === 'opportunity' && (
        <section className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="border border-rule p-4 space-y-3">
              <h2 className="text-base font-bold">Máy tính Chi phí cơ hội (Giờ lãng phí → Giá trị & Tuần sống)</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Giờ lãng phí / ngày</label>
                  <input type="number" min={0.5} max={16} step={0.5} value={wastedHrs} onChange={(e) => setWastedHrs(Number(e.target.value))} className="input text-sm" />
                </div>
                <div>
                  <label className="label text-xs">Thu nhập mục tiêu / tháng (VNĐ)</label>
                  <input type="number" min={0} step={1000000} value={monthlyIncome} onChange={(e) => setMonthlyIncome(Number(e.target.value))} className="input text-sm" />
                </div>
                <div>
                  <label className="label text-xs">Tuổi hiện tại</label>
                  <input type="number" min={10} max={90} value={age} onChange={(e) => setAge(Number(e.target.value))} className="input text-sm" />
                </div>
                <div>
                  <label className="label text-xs">Tuổi thọ dự kiến</label>
                  <input type="number" min={40} max={110} value={lifeExp} onChange={(e) => setLifeExp(Number(e.target.value))} className="input text-sm" />
                </div>
              </div>
              {opp.ok ? (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="border border-rule p-2.5 bg-mist">
                    <div className="text-base font-bold tabular-nums">{opp.yearlyCost.toLocaleString('vi-VN')} đ/năm</div>
                    <div className="text-coal">({opp.hoursPerYear} giờ/năm · {opp.hourlyValue.toLocaleString('vi-VN')} đ/giờ)</div>
                  </div>
                  <div className="border border-rule p-2.5 bg-bad-soft">
                    <div className="text-base font-bold tabular-nums">{opp.wakingWeeksLostLifetime} tuần tỉnh táo</div>
                    <div className="text-coal">mất đi trong {opp.weeksLeft.toLocaleString('vi-VN')} tuần còn lại ({opp.wakingSharePct}% giờ thức)</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-bad font-semibold">{opp.error}</p>
              )}
            </div>

            {/* 2-Min Visualization + Gain/Loss Amplifier */}
            <div className="border border-rule p-4 space-y-3">
              <h2 className="text-base font-bold">Hình dung Visualization 2 phút & Phóng đại Được / Mất</h2>
              <p className="text-xs text-coal">"Thích là một động từ": hành động 5 phút → tạo kết quả → sinh hứng thú. Nhắm mắt 2 phút hình dung rõ 2 kịch bản sau:</p>
              <div className="grid sm:grid-cols-2 gap-2">
                <textarea rows={2} value={gainText} onChange={(e) => setGainText(e.target.value)} placeholder="ĐƯỢC gì nếu kiên trì đủ 90 ngày?" className="input text-xs" />
                <textarea rows={2} value={lossText} onChange={(e) => setLossText(e.target.value)} placeholder="MẤT gì nếu tiếp tục trì hoãn thêm 1 năm?" className="input text-xs" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold tabular-nums">
                  {String(Math.floor(vizSec / 60)).padStart(2, '0')}:{String(vizSec % 60).padStart(2, '0')}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setVizRunning((v) => !v)} className="btn-primary text-xs min-h-[36px] px-3">
                    {vizRunning ? 'Tạm dừng' : 'Bắt đầu 2 phút'}
                  </button>
                  <button type="button" onClick={() => { setVizRunning(false); setVizSec(120); }} className="btn-ghost text-xs min-h-[36px] px-2.5">Đặt lại</button>
                </div>
              </div>
              <p className="text-xs text-coal">Đã thực hành: <strong>{state.data_collections.visualization_log.length}</strong> lần.</p>
            </div>
          </div>

          {/* Quantity -> Quality Trajectory & Skill Debt */}
          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-rule p-4 space-y-2.5">
              <h2 className="text-base font-bold">Thanh quỹ đạo "Lượng đổi thành Chất"</h2>
              <p className="text-xs text-coal">Cảnh báo: Học nửa vời rồi bỏ ở mốc 30–60% khiến bạn rơi ngược về mặt đất và tạo <em>Trauma</em> sợ thất bại. Hãy đẩy qua ngưỡng 30 phiên tích lũy!</p>
              <div className="flex justify-between text-xs font-semibold">
                <span>Độ cao quỹ đạo ({totalSessions}/30 phiên tích lũy)</span>
                <span>{trajectoryPct}%</span>
              </div>
              <div className="h-3 bg-mist border border-rule">
                <div className={`h-full ${trajectoryPct >= 80 ? 'bg-ok' : trajectoryPct >= 40 ? 'bg-cobalt' : 'bg-warn'}`} style={{ width: `${trajectoryPct}%` }} />
              </div>
            </div>

            <div className="border border-rule p-4 space-y-2.5">
              <h2 className="text-base font-bold">Bảng Trả nợ kỹ năng (Lãi kép vs Lỗ kép)</h2>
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
              <ul className="space-y-1 text-xs">
                {state.data_collections.skill_debt.map((s) => (
                  <li key={s.id} className={`flex justify-between px-2 py-1 border-l-4 ${s.direction === 'compound' ? 'border-ok bg-ok-soft' : 'border-bad bg-bad-soft'}`}>
                    <span><strong>{s.skill}</strong> ({s.minutes_per_day}p/ngày)</span>
                    <span>{s.direction === 'compound' ? 'Lãi kép' : 'Lỗ kép — cần trả nợ'}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* 6. PARETO 10 PRINCIPLES WIZARD + JEWISH AMPLIFIERS */}
      {sec === 'pareto' && (
        <section className="space-y-6">
          <div className="border border-rule p-4 space-y-3">
            <h2 className="text-base font-bold">Bộ khuếch đại Tư duy Do Thái</h2>
            <div className="grid md:grid-cols-3 gap-3 text-xs">
              {[
                ['prophetic', '1. Trí tưởng tượng Tiên tri', 'Kéo giãn mục tiêu lớn gấp 3–10 lần để ép não thoát tư duy nhỏ lẻ:'],
                ['survivor', '2. Trí thông minh Kẻ sống sót', 'Nhiệm vụ thoát vùng an toàn tuần này (đổi không gian / tăng cấp độ thử thách):'],
                ['imitation', '3. Bắt chước sáng tạo', 'Mô hình của người top đầu bạn học theo → điểm yếu của họ → cải tiến của riêng bạn:'],
              ].map(([key, title, desc]) => (
                <div key={key} className="space-y-1">
                  <label className="font-bold text-ink block">{title}</label>
                  <p className="text-coal">{desc}</p>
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

          <div className="border border-rule p-4 space-y-3">
            <h2 className="text-base font-bold">Wizard 10 Nguyên tắc Pareto 20/80</h2>
            <p className="text-xs text-coal">Điền nhanh các ô áp dụng cho Quân Domino hiện tại để cắt 80% việc râu ria ("Let the little bad things happen").</p>
            <div className="grid md:grid-cols-2 gap-3 text-xs">
              {PARETO_10_PRINCIPLES.map((p) => (
                <div key={p.id} className="border border-rule p-3 space-y-1">
                  <label className="font-bold text-ink block">#{p.n} {p.name}</label>
                  <p className="text-coal">{p.prompt}</p>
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
                    className="input text-xs min-h-[36px]"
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
