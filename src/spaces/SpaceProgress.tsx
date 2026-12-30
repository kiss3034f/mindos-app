// Space 3 — Tiến độ & Lỗi sai (Objective Tracking: Bloom + Calibration Gap, Error Log 20/80, Holdout 20%, Seinfeld 30-day Streak, Model Card & Transparency).
import { useEffect, useMemo, useState } from 'react';
import type { Question } from '../data/types';
import type { ContentReport, MindState } from '../state/schema';
import { METHODS, type NavTarget, type ProgressSubTab } from '../data/methods';
import { BIAS_BY_ID } from '../data/biases';
import { classifyGap } from '../engine/calibration';
import { computeUserLevelProgress } from '../engine/progression';
import { addDaysISO, todayISO } from '../engine/time';
import evalModelCard from '../data/eval_model_card.json';
import type { BankStats } from '../components/DataSettingsModal';
import { Accordion, SegmentedTabs } from '../components/Common';
import { Tab5Errors } from '../tabs/Tab5Errors';
import { TransparencyBlogPanel } from '../components/TransparencyBlogPanel';
import { AiLearningPanel } from '../components/AiLearningPanel';
import { IconFlame, IconShield } from '../components/Icons';

const PROGRESS_TABS: readonly { id: ProgressSubTab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan & Bloom' },
  { id: 'errors', label: 'Sổ Lỗi Sai 20/80' },
  { id: 'holdout', label: 'Holdout 20%' },
  { id: 'streak', label: 'Chuỗi Seinfeld 30 ngày' },
  { id: 'modelcard', label: 'Minh bạch & Model Card' },
  { id: 'transparency', label: 'Nhật kí Minh bạch' },
  { id: 'ai_memory', label: 'AI học từ bạn' },
];

const EDTECH_CRITERIA: { n: number; title: string; detail: string }[] = [
  { n: 1, title: 'Không giải bài hộ (4-Step Lock)', detail: 'Đáp án luôn khóa cho đến khi người học tự khóa dữ kiện và nhập suy luận.' },
  { n: 2, title: 'Đo lường khách quan (Holdout 20%)', detail: 'Tách riêng 20% câu hỏi chưa từng luyện để chống ảo giác học thuộc đề.' },
  { n: 3, title: 'Chống điểm mù (Calibration Gap)', detail: 'So sánh điểm tự đánh giá và năng lực thực theo 3 tầng Bloom.' },
  { n: 4, title: 'Chống quên khoa học (Ebbinghaus)', detail: 'Lặp lại ngắt quãng 24h → 3 ngày → 7 ngày → 30 ngày gắn trực tiếp từ lỗi sai.' },
  { n: 5, title: 'Cá nhân hóa có giải thích', detail: 'Mọi gợi ý trong Phác đồ 20/80 đều kèm lý do và cơ sở khoa học gốc.' },
  { n: 6, title: 'An toàn lứa tuổi & sức khỏe', detail: 'Cảnh báo ngủ đủ 7–8h cho học sinh THPT; từ chối kê đơn hay mẹo nguy hiểm.' },
  { n: 7, title: 'Quyền riêng tư (100% cục bộ)', detail: 'Dữ liệu nằm tại trình duyệt; API Key BYOK tách biệt và không xuất kèm JSON.' },
  { n: 8, title: 'Minh bạch sai số (Model Card)', detail: 'Công khai bộ kiểm định, khoảng tin cậy Wilson CI95% và nút báo lỗi từng câu.' },
];

export function SpaceProgress({
  state,
  holdoutPool,
  bankStats,
  activeSubTab,
  onChangeSubTab,
  onUpdateState,
  onReportError,
  onRunWeeklyReview,
  onRestartOnboarding,
  onNavigate,
  onNotify,
}: {
  state: MindState;
  holdoutPool: Question[];
  bankStats: BankStats;
  activeSubTab: ProgressSubTab;
  onChangeSubTab: (tab: ProgressSubTab) => void;
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onReportError: (r: ContentReport) => void;
  onRunWeeklyReview: () => void;
  onRestartOnboarding: () => void;
  onNavigate: (target: NavTarget) => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const today = todayISO();
  const cal = state.calibration;
  const pb = state.active_playbook;
  const gapClass = classifyGap(cal.calibration_gap);
  const levelProgress = useMemo(() => computeUserLevelProgress(state), [state]);
  const lastReview = state.data_collections.weekly_reviews[0];
  const coreMethod = METHODS[pb.core_strategy] ?? METHODS.foundation_recall;
  const execMethods = pb.execution_techniques.map((id) => METHODS[id]).filter(Boolean);
  const bioMethod = METHODS[pb.bio_fix] ?? METHODS.bio_maintain;

  // Seinfeld 30-day streak & Loss Aversion pledge state
  const streakDays = useMemo(() => {
    const arr: string[] = [];
    for (let i = 29; i >= 0; i--) arr.push(addDaysISO(today, -i));
    return arr;
  }, [today]);
  const streakSet = useMemo(() => new Set(state.data_collections.seinfeld_streak_dates), [state.data_collections.seinfeld_streak_dates]);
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

  const [pledgeText, setPledgeText] = useState(pb.loss_aversion_pledge);
  const [pledgePartner, setPledgePartner] = useState(pb.pledge_partner);
  const [pledgePenalty, setPledgePenalty] = useState(pb.pledge_penalty);
  useEffect(() => {
    setPledgeText(pb.loss_aversion_pledge);
    setPledgePartner(pb.pledge_partner);
    setPledgePenalty(pb.pledge_penalty);
  }, [pb.loss_aversion_pledge, pb.pledge_partner, pb.pledge_penalty]);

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

  const totalSessions = state.data_collections.focus_sessions.length + state.data_collections.seinfeld_streak_dates.length;
  const trajectoryPct = Math.min(100, Math.round((totalSessions / 30) * 100));

  const reports = state.data_collections.content_reports;
  const reportedIds = new Set(reports.map((r) => r.question_id));
  const verifiedPct = bankStats.total > 0 ? Math.round(((bankStats.total - reportedIds.size) / bankStats.total) * 1000) / 10 : 100;

  const handleExportReports = () => {
    const blob = new Blob([JSON.stringify(reports, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-error-reports-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Đã xuất danh sách báo lỗi nội dung (.json).', 'ok');
  };

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-heading tracking-tight">Tiến độ & Lỗi sai</h1>
            <p className="text-sm text-muted mt-0.5">
              Đo lường khách quan qua thang Bloom, Calibration Gap, Sổ Lỗi Sai 20/80, Holdout 20% và Chuỗi Seinfeld.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ space: 'study', studySubTab: 'mock' })}
              className="btn-primary text-xs min-h-[36px]"
            >
              Kiểm tra áp lực thật
            </button>
            <button type="button" onClick={onRunWeeklyReview} className="btn-secondary text-xs min-h-[36px]">
              Cập nhật đánh giá tuần (7 ngày)
            </button>
            <button type="button" onClick={onRestartOnboarding} className="btn-ghost text-xs min-h-[36px]">
              Làm lại khảo sát chẩn đoán
            </button>
          </div>
        </div>

        <SegmentedTabs
          items={PROGRESS_TABS}
          value={activeSubTab}
          onChange={onChangeSubTab}
          ariaLabel="Phân khu Tiến độ & Lỗi sai"
        />
      </header>

      {/* 1. OVERVIEW & BLOOM */}
      {activeSubTab === 'overview' && (
        <section className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 card p-6 space-y-5">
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

            <div className="lg:col-span-6 space-y-4">
              {/* Mastery Tier Summary Card */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-heading">Tiến trình mở khóa cấp độ</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-xs font-bold">
                    {levelProgress.title}
                  </span>
                </div>
                <p className="text-xs text-body">{levelProgress.summaryText}</p>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-subtle border border-rule p-2.5">
                    <div className="text-lg font-bold tabular-nums text-ok">{levelProgress.stats.streakDays}</div>
                    <div className="text-muted">Ngày chuỗi</div>
                  </div>
                  <div className="rounded-xl bg-subtle border border-rule p-2.5">
                    <div className="text-lg font-bold tabular-nums text-brand">{levelProgress.stats.recallAndPracticeCount}</div>
                    <div className="text-muted">Phiên Recall/Đề</div>
                  </div>
                  <div className="rounded-xl bg-subtle border border-rule p-2.5">
                    <div className="text-lg font-bold tabular-nums text-violet-ui">{levelProgress.stats.holdoutCount}</div>
                    <div className="text-muted">Bài Holdout</div>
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
                  <p className="text-xs text-muted">Chưa phát hiện bẫy tâm lý nổi trội. Bạn có thể tự quét 13 bẫy trong Kho Phương pháp.</p>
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
                      onClick={() => onNavigate({ space: 'vault', vaultTool: 'biases' })}
                      className="text-xs font-semibold text-brand underline cursor-pointer"
                    >
                      Mở Bộ Quét 13 Bẫy tâm lý
                    </button>
                  </div>
                )}
              </Accordion>
            </div>
          </div>

          {lastReview && (
            <section className="callout-ok space-y-1.5">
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
        </section>
      )}

      {/* 2. ERROR LOG 20/80 */}
      {activeSubTab === 'errors' && (
        <Tab5Errors
          state={state}
          holdoutPool={holdoutPool}
          onUpdateState={onUpdateState}
          onReportError={onReportError}
          section="errors"
          embedded
        />
      )}

      {/* 3. HOLDOUT 20% */}
      {activeSubTab === 'holdout' && (
        <Tab5Errors
          state={state}
          holdoutPool={holdoutPool}
          onUpdateState={onUpdateState}
          onReportError={onReportError}
          section="holdout"
          embedded
        />
      )}

      {/* 4. SEINFELD 30-DAY STREAK */}
      {activeSubTab === 'streak' && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-ok-soft text-ok flex items-center justify-center">
                  <IconFlame className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-heading">Lưới Seinfeld 30 ngày</h2>
                  <p className="text-xs text-muted">Bấm vào từng ô ngày để đánh dấu đã hoàn thành Input KPI.</p>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${missed2InARow ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok'}`}>
                {missed2InARow ? 'Lỡ 2 ngày (×2)' : `Chuỗi ${currentStreak} ngày`}
              </span>
            </div>

            {missed2InARow && (
              <div className="callout-bad text-xs font-semibold">
                Cảnh báo: Bạn đã lỡ 2 ngày liên tiếp — hình phạt Loss Aversion kích hoạt gấp đôi (×2). Dùng Kaizen 6 phút để nối lại chuỗi ngay hôm nay!
              </div>
            )}

            <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
              {streakDays.map((iso) => {
                const done = streakSet.has(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => toggleStreakDate(iso)}
                    title={iso}
                    aria-label={`Ngày ${iso}${done ? ' (đã hoàn thành)' : ''}`}
                    className={`min-h-[42px] text-xs font-semibold rounded-xl border transition-colors cursor-pointer flex flex-col items-center justify-center ${
                      done
                        ? 'bg-ok text-white border-ok'
                        : iso === today
                        ? 'border-brand text-brand bg-brand-soft'
                        : 'border-rule bg-subtle text-body hover:border-brand'
                    }`}
                  >
                    <span>{iso.slice(8)}</span>
                    <span className="text-[10px] leading-none opacity-85">{done ? '✓' : iso.slice(5, 7)}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-rule space-y-2">
              <div className="flex justify-between text-xs font-semibold text-heading">
                <span>Quỹ đạo "Lượng đổi thành Chất" (vượt ngưỡng 30 phiên)</span>
                <span className="tabular-nums">{totalSessions}/30 ({trajectoryPct}%)</span>
              </div>
              <div className="h-3 rounded-full bg-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full ${trajectoryPct >= 80 ? 'bg-ok' : trajectoryPct >= 40 ? 'bg-brand' : 'bg-warn'}`}
                  style={{ width: `${trajectoryPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 card p-6 space-y-3 text-xs">
            <h2 className="text-base font-bold text-heading">Hợp đồng cam kết Loss Aversion (Phạt ×2)</h2>
            <p className="text-muted">Đặt cược mất mát cùng bạn đồng hành — nỗi đau mất mát giúp giữ kỷ luật gấp đôi.</p>
            <div>
              <label className="label text-xs">Cam kết Input KPI mỗi ngày</label>
              <input
                value={pledgeText}
                onChange={(e) => setPledgeText(e.target.value)}
                placeholder="VD: Hoàn thành ít nhất 1 phiên Parkinson 20p"
                className="input text-xs"
              />
            </div>
            <div>
              <label className="label text-xs">Bạn đồng hành giám sát</label>
              <input
                value={pledgePartner}
                onChange={(e) => setPledgePartner(e.target.value)}
                placeholder="Tên người giám sát"
                className="input text-xs"
              />
            </div>
            <div>
              <label className="label text-xs">Hình phạt cụ thể (×2 nếu lỡ 2 ngày liền)</label>
              <input
                value={pledgePenalty}
                onChange={(e) => setPledgePenalty(e.target.value)}
                placeholder="VD: Góp 50.000đ vào quỹ lớp"
                className="input text-xs"
              />
            </div>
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
                onNotify?.('Đã lưu hợp đồng cam kết Loss Aversion.', 'ok');
              }}
              className="btn-primary text-xs w-full"
            >
              Lưu hợp đồng cam kết
            </button>
          </div>
        </section>
      )}

      {/* 5. TRANSPARENCY & PUBLIC MODEL CARD */}
      {activeSubTab === 'modelcard' && (
        <section className="space-y-5">
          <div className="card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
                  <IconShield className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-heading">Model Card & Báo cáo minh bạch công khai</h2>
                  <p className="text-xs text-muted">
                    Tỷ lệ câu hỏi chưa có báo lỗi sai số: <strong className="text-heading">{verifiedPct}%</strong> ({bankStats.total - reportedIds.size}/{bankStats.total} câu).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {evalModelCard.generated_at && (
                  <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
                    {evalModelCard.mode === 'live' ? 'Live API' : 'Offline dryrun'} · {evalModelCard.total} câu ({evalModelCard.dev_total}/{evalModelCard.holdout_total})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onChangeSubTab('transparency')}
                  className="text-xs font-semibold text-brand underline cursor-pointer"
                >
                  Xem Nhật kí Minh bạch &amp; Lỗi đã sửa →
                </button>
              </div>
            </div>

            {evalModelCard.generated_at && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    ['Overall Pass', `${evalModelCard.metrics.overall_pass_pct}%`, `CI95: ${evalModelCard.metrics.wilson_ci_95[0]}–${evalModelCard.metrics.wilson_ci_95[1]}%`],
                    ['Retrieval Hit@5', `${evalModelCard.metrics.retrieval_hit_at_5_pct}%`, `MRR: ${evalModelCard.metrics.retrieval_mrr}`],
                    ['Core Accuracy', `${evalModelCard.metrics.core_accuracy_pct}%`, 'Chuyên môn'],
                    ['Faithfulness', `${evalModelCard.metrics.faithfulness_pct}%`, `Ảo giác: ${evalModelCard.metrics.hallucination_rate_pct}%`],
                    ['Socratic Lock', `${evalModelCard.metrics.socratic_compliance_pct}%`, 'Khóa 4 bước'],
                    ['Abstention', `${evalModelCard.metrics.abstention_accuracy_pct}%`, 'An toàn'],
                  ].map(([label, val, sub]) => (
                    <div key={label} className="rounded-xl border border-rule bg-subtle p-3">
                      <div className="text-muted">{label}</div>
                      <div className="text-base font-bold tabular-nums text-heading mt-0.5">{val}</div>
                      <div className="text-[11px] text-muted">{sub}</div>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] text-muted">
                  Bộ chuẩn: <code>{evalModelCard.dataset}</code> · Run: <code>{evalModelCard.run_name}</code> · Cập nhật: {new Date(evalModelCard.generated_at).toLocaleString('vi-VN')}
                </div>
                <div className="callout text-xs">
                  <strong>Phạm vi đo lường:</strong> Các chỉ số kiểm định trên phản ánh <strong>chế độ bám nguồn (Chế độ 1: Chỉ theo tài liệu của tôi &amp; Chế độ 2: Kết hợp tài liệu &amp; AI ngoài)</strong>. Chế độ 3 (<strong>AI ngoài tự do</strong>) phụ thuộc mô hình AI bên ngoài qua API Key cá nhân — hãy luôn đối chiếu SGK và tự kiểm chứng bước suy luận.
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-rule">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-subtle text-left text-heading">
                    <th className="p-2.5 border-b border-rule">Nhánh</th>
                    <th className="p-2.5 border-b border-rule">Tổng</th>
                    <th className="p-2.5 border-b border-rule">Practice (80%)</th>
                    <th className="p-2.5 border-b border-rule">Holdout (20%)</th>
                    <th className="p-2.5 border-b border-rule">Bloom C1/C2/C3</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {bankStats.byTrack.map((row) => (
                    <tr key={row.track}>
                      <td className="p-2.5 font-semibold text-heading">{row.label}</td>
                      <td className="p-2.5 tabular-nums">{row.total}</td>
                      <td className="p-2.5 tabular-nums">{row.practice}</td>
                      <td className="p-2.5 tabular-nums">{row.holdout}</td>
                      <td className="p-2.5 tabular-nums">{row.l1} / {row.l2} / {row.l3}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {reports.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-rule">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <strong className="text-heading">Báo lỗi nội dung đã ghi nhận ({reports.length})</strong>
                  <button type="button" onClick={handleExportReports} className="text-brand font-semibold underline cursor-pointer">
                    Xuất báo lỗi (.json)
                  </button>
                </div>
                <ul className="text-xs space-y-1 max-h-36 overflow-y-auto rounded-xl border border-rule p-3 bg-subtle">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <strong className="text-heading">{r.question_id}</strong> ({r.kind}): {r.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="card p-6 space-y-3">
            <h2 className="text-base font-bold text-heading">8 tiêu chí EdTech an toàn & minh bạch</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {EDTECH_CRITERIA.map((c) => (
                <div key={c.n} className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1">
                  <div className="font-bold text-heading">#{c.n} {c.title}</div>
                  <p className="text-body leading-relaxed">{c.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. AI TRANSPARENCY AUDIT BLOG */}
      {activeSubTab === 'transparency' && (
        <TransparencyBlogPanel onOpenModelCard={() => onChangeSubTab('modelcard')} />
      )}

      {/* 7. ADAPTIVE AI LEARNING MEMORY */}
      {activeSubTab === 'ai_memory' && (
        <AiLearningPanel onNotify={onNotify} />
      )}
    </div>
  );
}
