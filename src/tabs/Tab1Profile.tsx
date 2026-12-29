// Tab 1 — Hồ sơ & Phác đồ 20/80 (Signature 4-Tier OS Stack + Bloom + Calibration Gap + Lean Playbook).
import { useEffect, useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import { METHODS, type Method, type TabId } from '../data/methods';
import { BIAS_BY_ID } from '../data/biases';
import { classifyGap } from '../engine/calibration';
import { dueCards } from '../engine/srs';
import { filterLoad } from '../engine/filter';
import { addDaysISO, daysBetweenISO, todayISO } from '../engine/time';

function MethodCard({
  method,
  reasons,
  badge,
  onGoTab,
}: {
  method: Method;
  reasons: string[];
  badge: string;
  onGoTab: (t: TabId) => void;
}) {
  const [showScience, setShowScience] = useState(false);
  return (
    <article className="border border-rule p-4 space-y-3 bg-paper">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="tag font-semibold text-ink">{badge}</span>
          <h3 className="text-base font-bold mt-1">{method.name}</h3>
        </div>
        <button type="button" onClick={() => onGoTab(method.tab)} className="btn-secondary text-xs min-h-[36px] px-3 py-1">
          {method.toolLabel}
        </button>
      </div>
      <p className="text-sm text-coal">{method.summary}</p>

      {/* Mandatory "Why chosen for you" */}
      <div className="bg-cobalt-soft border-l-4 border-cobalt px-3 py-2 text-xs space-y-1">
        <div className="font-bold text-ink">Vì sao hệ thống chọn phương pháp này cho bạn?</div>
        {reasons.length > 0 ? (
          <ul className="list-disc pl-4 space-y-0.5 text-ink">
            {reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        ) : (
          <p className="text-coal">Được kích hoạt theo hồ sơ chẩn đoán đầu vào của bạn.</p>
        )}
      </div>

      {/* Concrete steps */}
      <ol className="list-decimal pl-5 text-xs text-ink space-y-1">
        {method.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>

      {/* Mandatory Scientific Basis */}
      <div className="pt-1 border-t border-rule">
        <button
          type="button"
          onClick={() => setShowScience((v) => !v)}
          className="text-xs font-semibold text-cobalt underline cursor-pointer"
        >
          {showScience ? 'Ẩn cơ sở khoa học' : `Cơ sở khoa học / Nguyên lý gốc (${method.science.length})`}
        </button>
        {showScience && (
          <ul className="mt-2 space-y-1 text-xs text-coal">
            {method.science.map((sc, i) => (
              <li key={i}>
                <strong className="text-ink">{sc.name}:</strong> {sc.note}
              </li>
            ))}
          </ul>
        )}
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
  const [showLibrary, setShowLibrary] = useState(false);

  useEffect(() => {
    setDominoInput(state.active_playbook.domino_goal);
  }, [state.active_playbook.domino_goal]);

  const today = todayISO();
  const dueCount = useMemo(() => dueCards(state.data_collections.spaced_repetition_queue).length, [state.data_collections.spaced_repetition_queue]);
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
    onNotify?.('Đã lưu Quân Domino mục tiêu.', 'ok');
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hồ sơ & Phác đồ 20/80</h1>
          <p className="text-sm text-coal mt-1">
            {state.profile.grade_or_context || state.profile.track} · Mục tiêu: <strong>{state.profile.target_score}</strong>
            {daysToDeadline !== null && (
              <> · Còn <strong>{Math.max(0, daysToDeadline)} ngày</strong> tới hạn chót</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onRunWeeklyReview} className="btn-primary text-xs">
            Cập nhật đánh giá tuần (7 ngày)
          </button>
          <button type="button" onClick={onRestartOnboarding} className="btn-ghost text-xs">
            Làm lại khảo sát chẩn đoán
          </button>
        </div>
      </header>

      {/* Daily Action Strip */}
      <section aria-label="Tổng quan hành động hôm nay" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onGoTab('memory')}
          className="text-left border border-rule p-3 hover:border-cobalt bg-paper cursor-pointer"
        >
          <div className="text-xs text-coal">Thẻ Ebbinghaus đến hạn</div>
          <div className={`text-2xl font-bold tabular-nums mt-0.5 ${dueCount > 0 ? 'text-cobalt' : 'text-ok'}`}>{dueCount}</div>
        </button>
        <button
          type="button"
          onClick={() => onGoTab('focus')}
          className="text-left border border-rule p-3 hover:border-cobalt bg-paper cursor-pointer"
        >
          <div className="text-xs text-coal">Tập trung hôm nay</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5 text-ink">{todayFocusMin}p</div>
        </button>
        <button
          type="button"
          onClick={() => onGoTab('focus')}
          className="text-left border border-rule p-3 hover:border-cobalt bg-paper cursor-pointer"
        >
          <div className="text-xs text-coal">Chuỗi Seinfeld</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5 text-ink">{currentStreak} ngày</div>
        </button>
        <button
          type="button"
          onClick={() => onGoTab('focus')}
          className="text-left border border-rule p-3 hover:border-cobalt bg-paper cursor-pointer"
        >
          <div className="text-xs text-coal">Tải Máy lọc nước</div>
          <div className={`text-2xl font-bold tabular-nums mt-0.5 ${wf.state === 'overflow' ? 'text-bad' : wf.state === 'filling' ? 'text-warn' : 'text-ok'}`}>{wf.pct}%</div>
        </button>
      </section>

      {/* Alerts from Calibration Gap */}
      {pb.alerts.length > 0 && (
        <div className="space-y-2">
          {pb.alerts.map((a, i) => (
            <div key={i} className="callout-warn font-medium">
              {a}
            </div>
          ))}
        </div>
      )}

      {/* Bloom 3 Levels + Calibration Gap */}
      <section className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 border border-rule p-4 space-y-3">
          <h2 className="text-base font-bold">Biểu đồ năng lực 3 cấp độ Bloom</h2>
          {(
            [
              ['Cấp 1 · Nền tảng (Nhớ & Hiểu)', cal.level1_pct],
              ['Cấp 2 · Thực chiến (Vận dụng & Phân tích)', cal.level2_pct],
              ['Cấp 3 · Đột phá (Đánh giá & Sáng tạo)', cal.level3_pct],
            ] as const
          ).map(([label, pct]) => (
            <div key={label} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span>{label}</span>
                <span>{pct}%</span>
              </div>
              <div className="h-3 bg-mist border border-rule">
                <div
                  className={`h-full ${pct >= 70 ? 'bg-ok' : pct >= 50 ? 'bg-cobalt' : 'bg-bad'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="border border-rule p-4 flex flex-col justify-between space-y-3">
          <div>
            <h2 className="text-base font-bold">Calibration Gap (Điểm mù)</h2>
            <p className="text-xs text-coal mt-0.5">Điểm tự khai ({cal.self_score10}/10) − Thực tế ({cal.actual_score10}/10)</p>
          </div>
          <div className="text-3xl font-bold tracking-tight">
            {cal.calibration_gap > 0 ? `+${cal.calibration_gap}` : cal.calibration_gap}
          </div>
          <div
            className={`text-xs font-semibold px-2.5 py-1.5 border ${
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
      </section>

      {/* Signature 4-Tier OS Stack */}
      <section className="space-y-3">
        <h2 className="text-base font-bold">Ngăn xếp Hệ điều hành 4 tầng đang chạy</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="border-t-4 border-ok border-x border-b border-rule p-3 space-y-1">
            <div className="text-xs font-bold text-ok">Tầng 1 · Sinh học não bộ</div>
            <div className="text-sm font-semibold">{bioMethod.name}</div>
            <div className="text-xs text-coal">Ngủ {state.environment_and_bio.sleep_hours}h · Vận động {state.environment_and_bio.exercise_freq}b/tuần</div>
          </div>
          <div className="border-t-4 border-warn border-x border-b border-rule p-3 space-y-1">
            <div className="text-xs font-bold text-warn">Tầng 2 · Tâm lý & Môi trường</div>
            <div className="text-sm font-semibold">
              {cal.detected_biases.length > 0
                ? `${cal.detected_biases.length} bẫy tâm lý cần giải độc`
                : 'Tâm lý ổn định'}
            </div>
            <div className="text-xs text-coal">Screen Time: {state.environment_and_bio.screen_time_hours}h/ngày</div>
          </div>
          <div className="border-t-4 border-cobalt border-x border-b border-rule p-3 space-y-1">
            <div className="text-xs font-bold text-cobalt">Tầng 3 · Chiến lược 20/80</div>
            <div className="text-sm font-semibold">{pb.domino_goal || 'Chưa chốt Quân Domino'}</div>
            <div className="text-xs text-coal">Big Why: {state.profile.big_why.slice(0, 60) || '—'}</div>
          </div>
          <div className="border-t-4 border-ink border-x border-b border-rule p-3 space-y-1">
            <div className="text-xs font-bold text-ink">Tầng 4 · Kỹ thuật học</div>
            <div className="text-sm font-semibold">{coreMethod.name}</div>
            <div className="text-xs text-coal">+{execMethods.length} kỹ thuật thực thi tinh gọn</div>
          </div>
        </div>
      </section>

      {/* Domino Goal + Prophetic Goal */}
      <section className="border border-rule p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">1 Quân Domino mục tiêu (1–3 tháng)</h2>
          <span className="text-xs text-coal">Dồn 50–80% nguồn lực phá vỡ 1 mục tiêu quan trọng nhất</span>
        </div>
        <form onSubmit={saveDomino} className="flex flex-wrap gap-2">
          <input
            value={dominoInput}
            onChange={(e) => setDominoInput(e.target.value)}
            placeholder="VD: Làm chủ toàn bộ chuyên đề Hàm số & Khảo sát (Toán) trong 6 tuần"
            className="input flex-1 min-w-[240px]"
          />
          <button type="submit" className="btn-primary">Lưu Quân Domino</button>
        </form>
        {state.profile.prophetic_goal && (
          <div className="text-xs text-coal">
            <strong className="text-ink">Mục tiêu Tiên tri (kéo giãn):</strong> {state.profile.prophetic_goal}
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-rule">
          <div>
            <span className="font-bold text-ink">Input KPI hàng ngày:</span> {pb.daily_input_kpi}
          </div>
          <div>
            <span className="font-bold text-ink">Output KPI hàng tuần:</span> {pb.weekly_output_kpi}
          </div>
        </div>
      </section>

      {/* Lean Playbook (1 Core + <=2 Execution + 1 Bio-Fix) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Phác đồ tinh gọn đang kích hoạt (Lean System)</h2>
          <span className="text-xs text-coal">Giới hạn mặc định: 1 Chiến lược + tối đa 2 Kỹ thuật + 1 Bio-Fix</span>
        </div>

        <MethodCard method={coreMethod} reasons={reasonsFor(coreMethod.id)} badge="1. Chiến lược gốc (Core Strategy)" onGoTab={onGoTab} />

        <div className="grid md:grid-cols-2 gap-4">
          {execMethods.map((m, idx) => (
            <MethodCard
              key={m.id}
              method={m}
              reasons={reasonsFor(m.id)}
              badge={`2.${idx + 1} Kỹ thuật thực thi`}
              onGoTab={onGoTab}
            />
          ))}
        </div>

        <MethodCard method={bioMethod} reasons={reasonsFor(bioMethod.id)} badge="3. Hiệu chỉnh Phần cứng Sinh học (Bio-Fix)" onGoTab={onGoTab} />
      </section>

      {/* Top Detected Biases */}
      <section className="border border-rule p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Top bẫy tâm lý phát hiện được ({cal.detected_biases.length})</h2>
          <button type="button" onClick={() => onGoTab('lab')} className="text-xs underline font-semibold text-cobalt cursor-pointer">
            Mở Bộ Quét 13 Bẫy tâm lý
          </button>
        </div>
        {cal.detected_biases.length === 0 ? (
          <p className="text-sm text-coal">Chưa phát hiện bẫy tâm lý nổi trội. Bạn có thể tự quét 13 bẫy trong Bio-Mind Lab.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {cal.detected_biases.slice(0, 4).map((bid) => {
              const b = BIAS_BY_ID[bid];
              if (!b) return null;
              return (
                <div key={bid} className="border-l-4 border-warn bg-mist p-3 space-y-1 text-xs">
                  <div className="font-bold text-ink">#{b.n} Bẫy {b.name}</div>
                  <p className="text-coal">{b.system1}</p>
                  <p className="text-ink"><strong>Giải độc:</strong> {b.detox}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Latest Weekly Review */}
      {lastReview && (
        <section className="callout-ok space-y-1">
          <div className="font-bold">Kết quả đánh giá chu kỳ 7 ngày gần nhất ({new Date(lastReview.at).toLocaleDateString('vi-VN')})</div>
          <ul className="list-disc pl-5 space-y-0.5 text-xs">
            {lastReview.summary.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Extended Tool Library */}
      <section className="border-t border-rule pt-4">
        <button
          type="button"
          onClick={() => setShowLibrary((v) => !v)}
          className="btn-ghost text-xs"
        >
          {showLibrary ? 'Ẩn Thư viện Công cụ mở rộng' : `Mở Thư viện Công cụ mở rộng (${libraryMethods.length} mô-đun còn lại)`}
        </button>
        {showLibrary && (
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            {libraryMethods.map((m) => (
              <div key={m.id} className="border border-rule p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-ink">{m.name}</strong>
                  <button type="button" onClick={() => onGoTab(m.tab)} className="underline text-cobalt font-semibold cursor-pointer">
                    {m.toolLabel}
                  </button>
                </div>
                <p className="text-coal">{m.summary}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
