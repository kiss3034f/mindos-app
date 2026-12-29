// Tab 1 — Hồ sơ & Phác đồ 20/80 (One Primary Hero + 2-Column Bento + Accordions).
import { useEffect, useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import { METHODS, type Method, type TabId } from '../data/methods';
import { BIAS_BY_ID } from '../data/biases';
import { classifyGap } from '../engine/calibration';
import { dueCards } from '../engine/srs';
import { filterLoad } from '../engine/filter';
import { addDaysISO, daysBetweenISO, todayISO } from '../engine/time';
import { Accordion } from '../components/Common';
import {
  IconArrowRight,
  IconDroplet,
  IconEdit,
  IconFlame,
  IconFocus,
  IconMemory,
  IconPrinter,
  IconSparkles,
  IconTarget,
} from '../components/Icons';

function MethodCard({
  method,
  reasons,
  badge,
  tone,
  onGoTab,
}: {
  method: Method;
  reasons: string[];
  badge: string;
  tone: 'brand' | 'violet' | 'ok';
  onGoTab: (t: TabId) => void;
}) {
  const badgeCls =
    tone === 'ok'
      ? 'bg-ok-soft text-ok'
      : tone === 'violet'
      ? 'bg-violet-ui-soft text-violet-ui'
      : 'bg-brand-soft text-brand';

  return (
    <article className="rounded-xl border border-rule bg-card p-4 space-y-3 transition-all duration-200 hover:border-brand">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}>
            {badge}
          </span>
          <h3 className="text-base font-bold text-heading">{method.name}</h3>
        </div>
        <button
          type="button"
          onClick={() => onGoTab(method.tab)}
          className="btn-secondary text-xs min-h-[36px] px-3 py-1 shrink-0"
        >
          {method.toolLabel}
        </button>
      </div>

      <p className="text-sm text-body leading-relaxed line-clamp-2">{method.summary}</p>

      {/* Progressive Disclosure Accordions */}
      <div className="space-y-2 pt-1">
        <Accordion
          title="Vì sao hệ thống chọn phương pháp này cho bạn?"
          badge={`${Math.max(1, reasons.length)} lý do`}
          badgeTone="brand"
          className="shadow-none rounded-xl bg-subtle border-rule"
        >
          {reasons.length > 0 ? (
            <ul className="list-disc pl-4 space-y-1 text-xs text-heading">
              {reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">Được kích hoạt theo hồ sơ chẩn đoán đầu vào của bạn.</p>
          )}
        </Accordion>

        <Accordion
          title="Các bước thực hiện & Cơ sở khoa học"
          badge={`${method.science.length} nguồn`}
          badgeTone="violet"
          className="shadow-none rounded-xl"
        >
          <div className="space-y-3 text-xs">
            <ol className="list-decimal pl-5 text-heading space-y-1">
              {method.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            <div className="pt-2 border-t border-rule space-y-1 text-body">
              <div className="font-semibold text-heading">Cơ sở khoa học / Nguyên lý gốc:</div>
              <ul className="space-y-1">
                {method.science.map((sc, i) => (
                  <li key={i}>
                    <strong className="text-heading">{sc.name}:</strong> {sc.note}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Accordion>
      </div>
    </article>
  );
}

export function Tab1Profile({
  state,
  onUpdateState,
  onRunWeeklyReview,
  onRestartOnboarding,
  onGoTab,
  onNotify,
}: {
  state: MindState;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  onRunWeeklyReview: () => void;
  onRestartOnboarding: () => void;
  onGoTab: (t: TabId) => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const [dominoInput, setDominoInput] = useState(state.active_playbook.domino_goal);
  const [editingDomino, setEditingDomino] = useState(false);

  useEffect(() => {
    setDominoInput(state.active_playbook.domino_goal);
  }, [state.active_playbook.domino_goal]);

  const today = todayISO();
  const dueCount = useMemo(
    () => dueCards(state.data_collections.spaced_repetition_queue).length,
    [state.data_collections.spaced_repetition_queue],
  );
  const todayFocusMin = useMemo(
    () =>
      state.data_collections.focus_sessions
        .filter((s) => s.started_at.slice(0, 10) === today)
        .reduce((acc, s) => acc + s.minutes, 0),
    [state.data_collections.focus_sessions, today],
  );
  const currentStreak = useMemo(() => {
    const set = new Set(state.data_collections.seinfeld_streak_dates);
    let c = 0;
    let d = today;
    while (set.has(d)) {
      c++;
      d = addDaysISO(d, -1);
    }
    return c;
  }, [state.data_collections.seinfeld_streak_dates, today]);
  const wf = filterLoad(state.environment_and_bio.continuous_study_min ?? 0, todayFocusMin);

  const cal = state.calibration;
  const pb = state.active_playbook;
  const gapClass = classifyGap(cal.calibration_gap);

  const coreMethod = METHODS[pb.core_strategy] ?? METHODS.foundation_recall;
  const execMethods = pb.execution_techniques.map((id) => METHODS[id]).filter(Boolean);
  const bioMethod = METHODS[pb.bio_fix] ?? METHODS.bio_maintain;

  const reasonsFor = (id: string) => pb.why_recommended.find((w) => w.target === id)?.reasons ?? [];

  const daysToDeadline = state.profile.deadline ? daysBetweenISO(todayISO(), state.profile.deadline) : null;
  const lastReview = state.data_collections.weekly_reviews[0];

  const activeIds = new Set([pb.core_strategy, ...pb.execution_techniques, pb.bio_fix]);
  const libraryMethods = Object.values(METHODS).filter((m) => !activeIds.has(m.id));

  const saveDomino = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateState((prev) => ({
      ...prev,
      active_playbook: { ...prev.active_playbook, domino_goal: dominoInput.trim() },
    }));
    setEditingDomino(false);
    onNotify?.('Đã lưu Quân Domino mục tiêu.', 'ok');
  };

  const streakDays30 = useMemo(() => {
    const arr: string[] = [];
    for (let i = 29; i >= 0; i--) arr.push(addDaysISO(today, -i));
    return arr;
  }, [today]);
  const streakSet = useMemo(() => new Set(state.data_collections.seinfeld_streak_dates), [state.data_collections.seinfeld_streak_dates]);

  return (
    <div className="space-y-6">
      {/* Compact Page Heading Row */}
      <header className="flex flex-wrap items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-heading tracking-tight">Hồ sơ & Phác đồ 20/80</h1>
          <p className="text-sm text-muted mt-1">
            {state.profile.grade_or_context || state.profile.track} · Mục tiêu:{' '}
            <strong className="text-heading">{state.profile.target_score}</strong>
            {daysToDeadline !== null && (
              <>
                {' '}· Còn <strong className="text-heading">{Math.max(0, daysToDeadline)} ngày</strong> tới hạn chót
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="btn-secondary text-xs min-h-[38px]">
            <IconPrinter className="w-4 h-4 text-muted" />
            In Phác đồ A4
          </button>
          <button type="button" onClick={onRunWeeklyReview} className="btn-secondary text-xs min-h-[38px]">
            Cập nhật đánh giá tuần (7 ngày)
          </button>
          <button type="button" onClick={onRestartOnboarding} className="btn-ghost text-xs min-h-[38px]">
            Làm lại khảo sát chẩn đoán
          </button>
        </div>
      </header>

      {/* PRIMARY HERO BANNER — ONLY 1 Domino Goal + Today's 1 Input KPI + Hero CTA */}
      <section className="card p-6 border-l-4 border-l-brand no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-xs font-semibold">
                <IconTarget className="w-3.5 h-3.5" />
                Quân Domino duy nhất (1–3 tháng)
              </span>
              <button
                type="button"
                onClick={() => setEditingDomino((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand cursor-pointer"
              >
                <IconEdit className="w-3.5 h-3.5" />
                {editingDomino ? 'Hủy' : 'Sửa mục tiêu'}
              </button>
            </div>

            {!editingDomino ? (
              <h2 className="text-xl sm:text-2xl font-bold text-heading leading-snug">
                {pb.domino_goal || 'Chưa chốt Quân Domino mục tiêu — bấm "Sửa mục tiêu" để thiết lập'}
              </h2>
            ) : (
              <form onSubmit={saveDomino} className="flex flex-wrap gap-2 max-w-xl">
                <input
                  value={dominoInput}
                  onChange={(e) => setDominoInput(e.target.value)}
                  placeholder="VD: Làm chủ toàn bộ chuyên đề Hàm số trong 6 tuần"
                  className="input flex-1 min-w-[220px]"
                  autoFocus
                />
                <button type="submit" className="btn-primary text-xs">
                  Lưu Quân Domino
                </button>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 px-3 py-1.5 rounded-xl bg-subtle text-heading font-medium">
                <span className="font-bold text-brand shrink-0">Input KPI hôm nay:</span>
                <span>{pb.daily_input_kpi || 'Hoàn thành 1 phiên tập trung sâu'}</span>
              </span>
              {state.profile.prophetic_goal && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-ui-soft text-violet-ui font-semibold">
                  <IconSparkles className="w-3.5 h-3.5" />
                  Tiên tri: {state.profile.prophetic_goal}
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onGoTab('focus')}
              className="btn-hero w-full lg:w-auto px-6 min-h-[48px] text-sm"
            >
              Bắt đầu phiên tập trung ngay
              <IconArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Daily Action Strip */}
      <section aria-label="Tổng quan hành động hôm nay" className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <button type="button" onClick={() => onGoTab('memory')} className="card-interactive p-4 text-left cursor-pointer">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Thẻ Ebbinghaus đến hạn</span>
            <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${dueCount > 0 ? 'bg-brand-soft text-brand' : 'bg-ok-soft text-ok'}`}>
              <IconMemory className="w-4 h-4" />
            </span>
          </div>
          <div className={`text-2xl font-bold tabular-nums mt-2 ${dueCount > 0 ? 'text-brand' : 'text-ok'}`}>{dueCount}</div>
        </button>

        <button type="button" onClick={() => onGoTab('focus')} className="card-interactive p-4 text-left cursor-pointer">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Tập trung hôm nay</span>
            <span className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
              <IconFocus className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold tabular-nums mt-2 text-heading">{todayFocusMin}p</div>
        </button>

        <button type="button" onClick={() => onGoTab('focus')} className="card-interactive p-4 text-left cursor-pointer">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Chuỗi Seinfeld</span>
            <span className="w-8 h-8 rounded-xl bg-ok-soft text-ok flex items-center justify-center">
              <IconFlame className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold tabular-nums mt-2 text-ok">{currentStreak} ngày</div>
        </button>

        <button type="button" onClick={() => onGoTab('focus')} className="card-interactive p-4 text-left cursor-pointer">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Tải Máy lọc nước</span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                wf.state === 'overflow'
                  ? 'bg-bad-soft text-bad'
                  : wf.state === 'filling'
                  ? 'bg-warn-soft text-warn'
                  : 'bg-ok-soft text-ok'
              }`}
            >
              <IconDroplet className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-2 ${
              wf.state === 'overflow' ? 'text-bad' : wf.state === 'filling' ? 'text-warn' : 'text-ok'
            }`}
          >
            {wf.pct}%
          </div>
        </button>
      </section>

      {/* Calibration Alerts */}
      {pb.alerts.length > 0 && (
        <div className="space-y-2 no-print">
          {pb.alerts.map((a, i) => (
            <div key={i} className="callout-warn font-medium text-xs sm:text-sm">
              {a}
            </div>
          ))}
        </div>
      )}

      {/* 2-Column Bento Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {/* Left Column: Bloom 3 Levels + Calibration Gap + Collapsible Details */}
        <div className="lg:col-span-5 space-y-5">
          <div className="card p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-heading">Năng lực 3 cấp độ Bloom</h2>
              <p className="text-xs text-muted mt-0.5">Phân bổ từ bài chẩn đoán đầu vào</p>
            </div>

            <div className="space-y-3.5">
              {(
                [
                  ['Cấp 1 · Nền tảng (Nhớ & Hiểu)', cal.level1_pct, 'bg-ok'],
                  ['Cấp 2 · Thực chiến (Vận dụng)', cal.level2_pct, 'bg-brand'],
                  ['Cấp 3 · Đột phá (Đánh giá & Sáng tạo)', cal.level3_pct, 'bg-violet-ui'],
                ] as const
              ).map(([label, pct, barColor]) => (
                <div key={label} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-heading">
                    <span>{label}</span>
                    <span className="tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-rule space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-heading">Calibration Gap (Điểm mù)</div>
                  <div className="text-xs text-muted">
                    Tự khai {cal.self_score10}/10 − Thực tế {cal.actual_score10}/10
                  </div>
                </div>
                <div className="text-3xl font-bold tabular-nums text-heading tracking-tight">
                  {cal.calibration_gap > 0 ? `+${cal.calibration_gap}` : cal.calibration_gap}
                </div>
              </div>
              <div
                className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                  gapClass === 'DUNNING_KRUGER'
                    ? 'border-bad bg-bad-soft text-bad'
                    : gapClass === 'ANCHOR_LOW'
                    ? 'border-warn bg-warn-soft text-warn'
                    : 'border-ok bg-ok-soft text-ok'
                }`}
              >
                {gapClass === 'DUNNING_KRUGER'
                  ? 'Dunning-Kruger: Đang tự tin quá mức so với bài test'
                  : gapClass === 'ANCHOR_LOW'
                  ? 'Mỏ neo tự ti: Năng lực thực tốt hơn bạn nghĩ'
                  : 'Khớp thực tế: Tự đánh giá tương đối chính xác'}
              </div>
            </div>
          </div>

          <Accordion
            title="Ngăn xếp Hệ điều hành 4 tầng"
            subtitle="Sinh học · Tâm lý · 20/80 · Kỹ thuật"
          >
            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-ok-soft border border-rule">
                <div className="font-bold text-ok">Tầng 1 · Sinh học não bộ</div>
                <div className="font-semibold text-heading mt-0.5">{bioMethod.name}</div>
                <div className="text-body">Ngủ {state.environment_and_bio.sleep_hours}h · Vận động {state.environment_and_bio.exercise_freq}b/tuần</div>
              </div>
              <div className="p-3 rounded-xl bg-warn-soft border border-rule">
                <div className="font-bold text-warn">Tầng 2 · Tâm lý & Môi trường</div>
                <div className="font-semibold text-heading mt-0.5">
                  {cal.detected_biases.length > 0 ? `${cal.detected_biases.length} bẫy tâm lý cần giải độc` : 'Tâm lý ổn định'}
                </div>
                <div className="text-body">Screen Time: {state.environment_and_bio.screen_time_hours}h/ngày</div>
              </div>
              <div className="p-3 rounded-xl bg-brand-soft border border-rule">
                <div className="font-bold text-brand">Tầng 3 · Chiến lược 20/80</div>
                <div className="font-semibold text-heading mt-0.5">{pb.domino_goal || 'Chưa chốt Quân Domino'}</div>
                <div className="text-body">Output tuần: {pb.weekly_output_kpi}</div>
              </div>
              <div className="p-3 rounded-xl bg-violet-ui-soft border border-rule">
                <div className="font-bold text-violet-ui">Tầng 4 · Kỹ thuật học</div>
                <div className="font-semibold text-heading mt-0.5">{coreMethod.name}</div>
                <div className="text-body">+{execMethods.length} kỹ thuật thực thi tinh gọn</div>
              </div>
            </div>
          </Accordion>

          <Accordion
            title="Điểm mù & Bẫy tâm lý phát hiện được"
            badge={`${cal.detected_biases.length} bẫy`}
            badgeTone={cal.detected_biases.length > 0 ? 'warn' : 'ok'}
          >
            {cal.detected_biases.length === 0 ? (
              <p className="text-xs text-muted">Chưa phát hiện bẫy tâm lý nổi trội. Bạn có thể tự quét 13 bẫy trong Bio-Mind Lab.</p>
            ) : (
              <div className="space-y-2.5">
                {cal.detected_biases.slice(0, 4).map((bid) => {
                  const b = BIAS_BY_ID[bid];
                  if (!b) return null;
                  return (
                    <div key={bid} className="rounded-xl border-l-4 border-l-warn bg-warn-soft p-3 space-y-1 text-xs">
                      <div className="font-bold text-heading">#{b.n} Bẫy {b.name}</div>
                      <p className="text-body">{b.system1}</p>
                      <p className="text-heading"><strong>Giải độc:</strong> {b.detox}</p>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onGoTab('lab')}
                  className="text-xs font-semibold text-brand underline cursor-pointer"
                >
                  Mở Bộ Quét 13 Bẫy tâm lý
                </button>
              </div>
            )}
          </Accordion>
        </div>

        {/* Right Column: Lean Playbook Card */}
        <div className="lg:col-span-7 space-y-5">
          <div className="card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-heading">Phác đồ tinh gọn đang kích hoạt</h2>
                <p className="text-xs text-muted mt-0.5">Lean System Cap: tối đa 1 Core + 2 Kỹ thuật + 1 Bio-Fix</p>
              </div>
              <span className="tag font-semibold text-brand bg-brand-soft border-transparent">
                {1 + execMethods.length + 1} mô-đun
              </span>
            </div>

            <div className="space-y-3">
              <MethodCard
                method={coreMethod}
                reasons={reasonsFor(coreMethod.id)}
                badge="1. Chiến lược gốc (Core)"
                tone="brand"
                onGoTab={onGoTab}
              />

              {execMethods.map((m, idx) => (
                <MethodCard
                  key={m.id}
                  method={m}
                  reasons={reasonsFor(m.id)}
                  badge={`2.${idx + 1} Kỹ thuật thực thi`}
                  tone="violet"
                  onGoTab={onGoTab}
                />
              ))}

              <MethodCard
                method={bioMethod}
                reasons={reasonsFor(bioMethod.id)}
                badge="3. Hiệu chỉnh Sinh học (Bio-Fix)"
                tone="ok"
                onGoTab={onGoTab}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Latest Weekly Review */}
      {lastReview && (
        <section className="callout-ok space-y-1.5 no-print">
          <div className="font-bold text-sm">
            Kết quả đánh giá chu kỳ 7 ngày gần nhất ({new Date(lastReview.at).toLocaleDateString('vi-VN')})
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-xs">
            {lastReview.summary.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Extended Tool Library */}
      <Accordion
        title="Thư viện Công cụ mở rộng"
        subtitle="Chỉ mở khi bạn đã vận hành trơn tru phác đồ tinh gọn phía trên"
        badge={`${libraryMethods.length} mô-đun`}
        className="no-print"
      >
        <div className="grid md:grid-cols-2 gap-3">
          {libraryMethods.map((m) => (
            <div key={m.id} className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm text-heading">{m.name}</strong>
                <button
                  type="button"
                  onClick={() => onGoTab(m.tab)}
                  className="text-brand font-semibold hover:underline cursor-pointer shrink-0"
                >
                  {m.toolLabel}
                </button>
              </div>
              <p className="text-body line-clamp-2">{m.summary}</p>
            </div>
          ))}
        </div>
      </Accordion>

      {/* PRINT-ONLY 1-PAGE A4 VISUAL PLANNER */}
      <section className="print-only space-y-4">
        <div className="border-b-2 border-slate-900 pb-2 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 m-0">MindOS — Phác đồ 20/80 & Lưới Seinfeld 30 ngày</h1>
            <p className="text-xs text-slate-600 mt-1">
              {state.profile.grade_or_context || state.profile.track} · Mục tiêu: {state.profile.target_score}
              {daysToDeadline !== null ? ` · Còn ${Math.max(0, daysToDeadline)} ngày` : ''}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-600">
            <div>Ngày in: {today}</div>
            <div>Chuỗi hiện tại: {currentStreak} ngày</div>
          </div>
        </div>

        <div className="print-card p-3 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">1 Quân Domino mục tiêu (1–3 tháng)</div>
          <div className="text-base font-bold text-slate-900">{pb.domino_goal || 'Chưa thiết lập'}</div>
          <div className="grid grid-cols-2 gap-3 pt-1.5 text-[11px] border-t border-slate-200 mt-1.5">
            <div><strong>Input KPI ngày:</strong> {pb.daily_input_kpi || '—'}</div>
            <div><strong>Output KPI tuần:</strong> {pb.weekly_output_kpi || '—'}</div>
          </div>
        </div>

        <div className="print-card p-3 space-y-2">
          <div className="text-xs font-bold text-slate-900">Phác đồ tinh gọn đang kích hoạt (1 Core + ≤2 Kỹ thuật + 1 Bio-Fix)</div>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-300 p-1.5 w-28">Vai trò</th>
                <th className="border border-slate-300 p-1.5 w-44">Phương pháp</th>
                <th className="border border-slate-300 p-1.5">2 bước hành động trọng tâm</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['1. Core Strategy', coreMethod] as [string, Method],
                  ...execMethods.map((m, i): [string, Method] => [`2.${i + 1} Thực thi`, m]),
                  ['3. Bio-Fix', bioMethod] as [string, Method],
                ]
              ).map(([role, m]) => (
                <tr key={`${role}-${m.id}`}>
                  <td className="border border-slate-300 p-1.5 font-semibold align-top">{role}</td>
                  <td className="border border-slate-300 p-1.5 font-bold align-top">{m.name}</td>
                  <td className="border border-slate-300 p-1.5 align-top">
                    {m.steps.slice(0, 2).map((s, idx) => (
                      <div key={idx}>• {s}</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="print-card p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-900">Lưới Seinfeld 30 ngày (đánh dấu X mỗi ngày đạt Input KPI)</div>
            <div className="text-[11px] text-slate-600">Calibration Gap: {cal.calibration_gap > 0 ? `+${cal.calibration_gap}` : cal.calibration_gap} · Bloom: C1 {cal.level1_pct}% / C2 {cal.level2_pct}% / C3 {cal.level3_pct}%</div>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {streakDays30.map((iso) => {
              const done = streakSet.has(iso);
              return (
                <div
                  key={iso}
                  className={`border border-slate-300 rounded p-1.5 text-center text-[10px] ${
                    done ? 'bg-slate-800 text-white font-bold' : 'bg-white text-slate-700'
                  }`}
                >
                  <div>{iso.slice(5)}</div>
                  <div className="text-xs font-bold leading-tight mt-0.5">{done ? '✓' : '☐'}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="print-card p-2.5 text-[11px] flex justify-between gap-4">
          <span><strong>Cam kết Loss Aversion:</strong> {pb.loss_aversion_pledge || 'Giữ tối thiểu 1 phiên tập trung mỗi ngày.'}</span>
          <span><strong>Phạt ×2:</strong> {pb.pledge_penalty || '—'}</span>
        </div>
      </section>
    </div>
  );
}
