// Space 1 — Hôm nay (Zero-Clutter Default Home Hub: 3-Level Progression + 1 Priority Card + 4-Card Intent Launcher + Compact Lean Playbook Strip).
import { useEffect, useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import { METHODS, type Method, type NavTarget } from '../data/methods';
import { computeNextPriorityAction, computeUserLevelProgress, type MasteryLevel } from '../engine/progression';
import { dueCards } from '../engine/srs';
import { addDaysISO, daysBetweenISO, todayISO } from '../engine/time';
import { getLastBackupAt, shouldShowBackupNudge } from '../state/storage';
import {
  IconArrowRight,
  IconCheck,
  IconDownload,
  IconEdit,
  IconFocus,
  IconHeartPulse,
  IconMemory,
  IconPrinter,
  IconSparkles,
  IconSteps,
  IconTarget,
  IconX,
  IconZap,
} from '../components/Icons';

const LEVEL_BADGE_CLS: Record<MasteryLevel, string> = {
  1: 'bg-ok-soft text-ok',
  2: 'bg-brand-soft text-brand',
  3: 'bg-violet-ui-soft text-violet-ui',
};

const INTENT_CARDS: {
  id: string;
  title: string;
  subtitle: string;
  hint: string;
  tone: 'brand' | 'ok' | 'violet' | 'warn';
  Icon: typeof IconZap;
  target: NavTarget;
}[] = [
  {
    id: 'intent_focus',
    title: 'Đang lười / Khó tập trung',
    subtitle: 'Bật đồng hồ Parkinson 20p / Kaizen 6p + nghi thức Zanshin ở chế độ không xao nhãng.',
    hint: 'Vào ngay Timer Zen',
    tone: 'brand',
    Icon: IconFocus,
    target: { space: 'study', studySubTab: 'focus', focusPreset: 'parkinson20', distractionFree: true, openZanshin: true },
  },
  {
    id: 'intent_memory',
    title: 'Học bài mới / Nhớ lý thuyết',
    subtitle: 'Mở Active Recall Giấy Trắng, hàng đợi Ebbinghaus & Kho Nguồn cá nhân.',
    hint: 'Ghi nhớ lâu',
    tone: 'ok',
    Icon: IconMemory,
    target: { space: 'study', studySubTab: 'memory', memoryTool: 'recall' },
  },
  {
    id: 'intent_practice',
    title: 'Luyện đề / Gỡ lỗi sai nhảm',
    subtitle: 'Vào Phòng Đọc đề 4 bước (Feynman – Chavruta) đã lọc theo môn bạn chọn.',
    hint: 'Khóa đáp án 4 bước',
    tone: 'violet',
    Icon: IconSteps,
    target: { space: 'study', studySubTab: 'practice', practiceMode: 'room4' },
  },
  {
    id: 'intent_recovery',
    title: 'Mệt mỏi / Mất phương hướng',
    subtitle: 'Xem lại Phác đồ 20/80 + kiểm tra nhanh Giấc ngủ, Nước Galpin & Bẫy tâm lý.',
    hint: 'Tối ưu não bộ',
    tone: 'warn',
    Icon: IconHeartPulse,
    target: { space: 'vault', vaultRecovery: true, vaultTool: null },
  },
];

export function SpaceToday({
  state,
  customSourceCount = 0,
  onUpdateState,
  onNavigate,
  onQuickBackup,
  onNotify,
}: {
  state: MindState;
  customSourceCount?: number;
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onNavigate: (target: NavTarget) => void;
  onQuickBackup?: () => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const [editingDomino, setEditingDomino] = useState(false);
  const [dominoInput, setDominoInput] = useState(state.active_playbook.domino_goal);
  const [backupDismissed, setBackupDismissed] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => getLastBackupAt());

  const showBackupNudge = useMemo(
    () =>
      !backupDismissed &&
      shouldShowBackupNudge({
        state,
        customSourceCount,
        lastBackupAt,
      }),
    [backupDismissed, state, customSourceCount, lastBackupAt],
  );

  useEffect(() => {
    setDominoInput(state.active_playbook.domino_goal);
  }, [state.active_playbook.domino_goal]);

  const today = todayISO();
  const levelProgress = useMemo(() => computeUserLevelProgress(state), [state]);
  const priorityAction = useMemo(() => computeNextPriorityAction(state), [state]);
  const previewAll = Boolean(state.settings.preview_all_levels);
  const showQuickStart = !state.settings.quick_start_dismissed;

  const dueCount = useMemo(
    () => dueCards(state.data_collections.spaced_repetition_queue).length,
    [state.data_collections.spaced_repetition_queue],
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

  const daysToDeadline = state.profile.deadline ? daysBetweenISO(today, state.profile.deadline) : null;
  const cal = state.calibration;
  const pb = state.active_playbook;

  const coreMethod = METHODS[pb.core_strategy] ?? METHODS.foundation_recall;
  const execMethods = pb.execution_techniques.slice(0, 2).map((id) => METHODS[id]).filter(Boolean);
  const bioMethod = METHODS[pb.bio_fix] ?? METHODS.bio_maintain;

  const mapMethodToNav = (m: Method): NavTarget => {
    if (m.tab === 'focus') return { space: 'study', studySubTab: 'focus' };
    if (m.tab === 'practice') return { space: 'study', studySubTab: 'practice', practiceMode: 'room4' };
    if (m.tab === 'memory') return { space: 'study', studySubTab: 'memory', memoryTool: m.id === 'kaizen6' ? 'kaizen' : 'srs' };
    if (m.tab === 'errors') return { space: 'progress', progressSubTab: 'holdout' };
    return { space: 'vault', vaultTool: 'sleep' };
  };

  const streakDays30 = useMemo(() => {
    const arr: string[] = [];
    for (let i = 29; i >= 0; i--) arr.push(addDaysISO(today, -i));
    return arr;
  }, [today]);
  const streakSet = useMemo(() => new Set(state.data_collections.seinfeld_streak_dates), [state.data_collections.seinfeld_streak_dates]);

  const saveDomino = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateState((prev) => ({
      ...prev,
      active_playbook: { ...prev.active_playbook, domino_goal: dominoInput.trim() },
    }));
    setEditingDomino(false);
    onNotify?.('Đã cập nhật Quân Domino mục tiêu.', 'ok');
  };

  return (
    <div className="space-y-6">
      {/* Compact Page Heading */}
      <header className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-heading tracking-tight">Hôm nay học gì?</h1>
          <p className="text-sm text-muted mt-0.5">
            {state.profile.grade_or_context || state.profile.track || 'Hồ sơ cá nhân'}
            {state.profile.target_score > 0 && (
              <> · Mục tiêu: <strong className="text-heading">{state.profile.target_score}</strong></>
            )}
            {daysToDeadline !== null && (
              <> · Còn <strong className="text-heading">{Math.max(0, daysToDeadline)} ngày</strong></>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className="btn-secondary text-xs min-h-[36px] px-3">
            <IconPrinter className="w-4 h-4 text-muted" />
            In Phác đồ A4
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ space: 'progress', progressSubTab: 'overview' })}
            className="btn-ghost text-xs min-h-[36px] px-3"
          >
            Xem Bloom & Báo cáo →
          </button>
        </div>
      </header>

      {/* 7-DAY PERIODIC LOCAL BACKUP NUDGE */}
      {showBackupNudge && onQuickBackup && (
        <section
          aria-label="Nhắc sao lưu dữ liệu"
          className="rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs no-print"
        >
          <p className="text-heading font-medium leading-relaxed flex-1 min-w-[220px]">
            Dữ liệu học tập đang lưu trên trình duyệt này. Tải bản sao lưu (<code>.json</code>) để không mất chuỗi ngày học khi đổi máy nhé!
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onQuickBackup();
                setLastBackupAt(new Date().toISOString());
                setBackupDismissed(true);
              }}
              className="btn-primary text-xs min-h-[34px] px-3 py-1"
            >
              <IconDownload className="w-3.5 h-3.5" />
              Sao lưu ngay
            </button>
            <button
              type="button"
              aria-label="Ẩn nhắc sao lưu"
              onClick={() => setBackupDismissed(true)}
              className="w-8 h-8 rounded-lg text-muted hover:text-heading hover:bg-card flex items-center justify-center cursor-pointer"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* 1-TIME DISMISSIBLE 30-SECOND MINI GUIDE */}
      {showQuickStart && (
        <section
          aria-label="Hướng dẫn bắt đầu nhanh"
          className="card p-5 bg-brand-soft border-brand/40 space-y-4 no-print"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
                <IconZap className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-heading">Bắt đầu từ đâu trong 30 giây?</h2>
                <p className="text-xs text-body">Không cần học hết 18 công cụ ngay — chỉ đi theo 3 bước cực gọn này.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, quick_start_dismissed: true },
                }), true)
              }
              aria-label="Ẩn hướng dẫn bắt đầu nhanh"
              className="w-8 h-8 rounded-lg text-muted hover:text-heading hover:bg-card flex items-center justify-center shrink-0 cursor-pointer"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            {[
              ['1', 'Chọn 1 việc duy nhất', 'Bấm nút màu chàm ở thẻ "Làm gì trước ngay lúc này?" để bắt đầu ngay mà không phải nghĩ.'],
              ['2', 'Đang cần gì bấm nấy', 'Dùng 4 thẻ ý định bên dưới: khó tập trung → Timer, nhớ bài → Recall, luyện đề → 4 bước.'],
              ['3', 'Mở khóa theo cấp độ', 'Giữ chuỗi đều để lên Cấp 2 & Cấp 3 — kỹ thuật nâng cao sẽ tự mở gọn gàng.'],
            ].map(([num, title, desc]) => (
              <div key={num} className="rounded-xl bg-card border border-rule p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-heading">
                  <span className="w-5 h-5 rounded-full bg-brand text-white text-[11px] flex items-center justify-center shrink-0">
                    {num}
                  </span>
                  {title}
                </div>
                <p className="text-body leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, quick_start_dismissed: true },
                }), true)
              }
              className="btn-secondary text-xs min-h-[34px] px-3.5 py-1"
            >
              Đã hiểu, ẩn hướng dẫn
            </button>
          </div>
        </section>
      )}

      {/* PROGRESSIVE LEVEL BANNER (3-Level Progression + Preview All Toggle) */}
      <section aria-label="Lộ trình 3 cấp độ" className="card p-5 space-y-3.5 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${LEVEL_BADGE_CLS[levelProgress.level]}`}>
                {levelProgress.title}
              </span>
              {levelProgress.nextLevelTitle && (
                <span className="text-xs text-muted">→ tiếp theo: <strong className="text-heading">{levelProgress.nextLevelTitle}</strong></span>
              )}
            </div>
            <p className="text-xs text-body">{levelProgress.summaryText}</p>
          </div>

          <button
            type="button"
            aria-pressed={previewAll}
            onClick={() =>
              onUpdateState((prev) => ({
                ...prev,
                settings: { ...prev.settings, preview_all_levels: !prev.settings.preview_all_levels },
              }), true)
            }
            className={`text-xs min-h-[34px] px-3 py-1 rounded-full border font-semibold transition-colors cursor-pointer shrink-0 ${
              previewAll
                ? 'border-violet-ui bg-violet-ui-soft text-violet-ui'
                : 'border-rule bg-subtle text-body hover:border-brand hover:text-heading'
            }`}
          >
            {previewAll ? '✓ Đang xem trước mọi cấp độ' : 'Xem trước mọi cấp độ'}
          </button>
        </div>

        {/* Clean Progress Bar */}
        <div className="space-y-2">
          <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${levelProgress.progressPct}%`,
                background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-emerald))',
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-2">
              {levelProgress.requirements.map((req) => (
                <span
                  key={req.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold ${
                    req.met ? 'bg-ok-soft text-ok' : 'bg-subtle text-body border border-rule'
                  }`}
                >
                  {req.met && <IconCheck className="w-3 h-3" />}
                  {req.label}: <span className="tabular-nums">{Math.min(req.current, req.target)}/{req.target}</span>
                </span>
              ))}
            </div>
            <span className="font-bold tabular-nums text-brand">{levelProgress.progressPct}%</span>
          </div>
        </div>
      </section>

      {/* 1 CLEAR "LÀM GÌ TRƯỚC NGAY LÚC NÀY?" PRIORITY CARD */}
      <section className="card p-6 border-l-4 border-l-brand no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-xs font-bold">
                <IconTarget className="w-3.5 h-3.5" />
                Làm gì trước ngay lúc này?
              </span>
              <span className="text-xs font-medium text-muted">{priorityAction.badge}</span>
            </div>

            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-heading leading-snug">{priorityAction.title}</h2>
              <p className="text-sm text-body mt-1">{priorityAction.description}</p>
            </div>

            {/* Compact Domino Goal line with inline edit */}
            <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
              {!editingDomino ? (
                <>
                  <span className="px-3 py-1.5 rounded-xl bg-subtle text-heading">
                    <strong className="text-brand">Quân Domino:</strong>{' '}
                    {pb.domino_goal || 'Chưa thiết lập mục tiêu 1–3 tháng'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingDomino(true)}
                    className="inline-flex items-center gap-1 font-medium text-muted hover:text-brand cursor-pointer"
                  >
                    <IconEdit className="w-3.5 h-3.5" />
                    Sửa
                  </button>
                </>
              ) : (
                <form onSubmit={saveDomino} className="flex flex-wrap gap-2 w-full max-w-lg">
                  <input
                    value={dominoInput}
                    onChange={(e) => setDominoInput(e.target.value)}
                    placeholder="VD: Làm chủ chuyên đề Hàm số trong 6 tuần"
                    className="input text-xs min-h-[36px] flex-1 min-w-[200px]"
                    autoFocus
                  />
                  <button type="submit" className="btn-primary text-xs min-h-[36px] px-3 py-1">Lưu</button>
                  <button type="button" onClick={() => setEditingDomino(false)} className="btn-ghost text-xs min-h-[36px] px-3 py-1">Hủy</button>
                </form>
              )}
              {dueCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand font-semibold">
                  {dueCount} thẻ đến hạn
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(priorityAction.target)}
              className="btn-hero w-full lg:w-auto px-7 min-h-[50px] text-sm"
            >
              {priorityAction.ctaLabel}
              <IconArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-CARD INTENT LAUNCHER ("Bạn đang cần gì lúc này?") */}
      <section aria-label="Bạn đang cần gì lúc này?" className="space-y-3 no-print">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-heading">Bạn đang cần gì lúc này?</h2>
            <p className="text-xs text-muted">Chọn đúng trạng thái hiện tại — MindOS đưa bạn thẳng vào công cụ phù hợp nhất.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {INTENT_CARDS.map((item) => {
            const Icon = item.Icon;
            const iconBg =
              item.tone === 'ok'
                ? 'bg-ok-soft text-ok'
                : item.tone === 'violet'
                ? 'bg-violet-ui-soft text-violet-ui'
                : item.tone === 'warn'
                ? 'bg-warn-soft text-warn'
                : 'bg-brand-soft text-brand';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="card-interactive p-5 text-left flex items-start gap-4 cursor-pointer group"
              >
                <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconBg}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-heading group-hover:text-brand transition-colors">
                      {item.title}
                    </h3>
                    <IconArrowRight className="w-4 h-4 text-muted group-hover:text-brand group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-xs text-body leading-relaxed">{item.subtitle}</p>
                  <span className="inline-block text-[11px] font-semibold text-brand pt-0.5">{item.hint}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Calibration Alerts (compact, only if active) */}
      {pb.alerts.length > 0 && (
        <div className="space-y-2 no-print">
          {pb.alerts.slice(0, 2).map((a, i) => (
            <div key={i} className="callout-warn font-medium text-xs">
              {a}
            </div>
          ))}
        </div>
      )}

      {/* COMPACT LEAN PLAYBOOK STRIP — Strictly 1 Core + ≤2 Techniques + 1 Bio-Fix */}
      <section aria-label="Phác đồ tinh gọn đang kích hoạt" className="card p-5 space-y-3.5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-heading">Phác đồ tinh gọn đang kích hoạt</h2>
            <p className="text-xs text-muted">Chỉ giữ 1 Chiến lược gốc + {execMethods.length} Kỹ thuật + 1 Bio-Fix để tránh quá tải.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ space: 'vault', vaultTool: null })}
            className="text-xs font-semibold text-brand hover:underline cursor-pointer"
          >
            Xem thêm trong Kho Phương pháp →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              { role: '1. Chiến lược gốc', method: coreMethod, cls: 'bg-brand-soft text-brand' },
              ...execMethods.map((m, i) => ({
                role: `2.${i + 1} Kỹ thuật`,
                method: m,
                cls: 'bg-violet-ui-soft text-violet-ui',
              })),
              { role: '3. Bio-Fix', method: bioMethod, cls: 'bg-ok-soft text-ok' },
            ] as { role: string; method: Method; cls: string }[]
          ).map(({ role, method, cls }) => (
            <button
              key={`${role}-${method.id}`}
              type="button"
              onClick={() => onNavigate(mapMethodToNav(method))}
              className="rounded-xl border border-rule bg-subtle hover:bg-card hover:border-brand p-3.5 text-left space-y-1.5 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-1">
                <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${cls}`}>
                  {role}
                </span>
                <div className="text-xs font-bold text-heading leading-snug line-clamp-2">{method.name}</div>
              </div>
              <span className="text-[11px] font-semibold text-brand inline-flex items-center gap-1 pt-1">
                Mở ngay <IconArrowRight className="w-3 h-3" />
              </span>
            </button>
          ))}
        </div>

        {state.profile.prophetic_goal && (
          <div className="flex items-center gap-1.5 text-xs text-violet-ui font-medium pt-1">
            <IconSparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Mục tiêu tiên tri: {state.profile.prophetic_goal}</span>
          </div>
        )}
      </section>

      {/* PRINT-ONLY 1-PAGE A4 VISUAL PLANNER (preserved intact) */}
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
            <div>Chuỗi hiện tại: {currentStreak} ngày · {levelProgress.title}</div>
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
            <div className="text-[11px] text-slate-600">
              Calibration Gap: {cal.calibration_gap > 0 ? `+${cal.calibration_gap}` : cal.calibration_gap} · Bloom: C1 {cal.level1_pct}% / C2 {cal.level2_pct}% / C3 {cal.level3_pct}%
            </div>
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
