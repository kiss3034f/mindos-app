// Space 4 — Kho Phương pháp (Method Vault with Level & Purpose filters + Bio-Mind Lab deep-dive tools + Quick Recovery view).
import { useMemo, useState } from 'react';
import type { MindState } from '../state/schema';
import {
  METHOD_PURPOSE_LABEL,
  METHODS,
  VAULT_CATALOG,
  type MethodPurpose,
  type NavTarget,
  type VaultToolId,
} from '../data/methods';
import type { MasteryLevel } from '../engine/progression';
import { galpin } from '../engine/water';
import { Tab6Lab } from '../tabs/Tab6Lab';
import {
  IconArrowRight,
  IconBed,
  IconDroplet,
  IconFilter,
  IconHeartPulse,
  IconX,
} from '../components/Icons';

const LEVEL_BADGE: Record<1 | 2 | 3, string> = {
  1: 'bg-ok-soft text-ok',
  2: 'bg-brand-soft text-brand',
  3: 'bg-violet-ui-soft text-violet-ui',
};

const PURPOSE_BADGE: Record<MethodPurpose, string> = {
  procrastination: 'bg-warn-soft text-warn',
  memory: 'bg-ok-soft text-ok',
  practice: 'bg-brand-soft text-brand',
  bio_mind: 'bg-violet-ui-soft text-violet-ui',
};

const TOOL_TITLE: Record<VaultToolId, string> = {
  sleep: 'Giấc ngủ 90p & Siesta 26p',
  nutrition: 'Nước Galpin & 6 mẹo hạ đỉnh Glucose',
  exercise: '5 cấp độ Vận động & 7 Bài tập Tinh thần',
  biases: 'Bộ Quét 13 Bẫy Tâm Lý',
  opportunity: 'Chi phí Cơ hội, Screen Time & Hình dung 2 phút',
  pareto: 'Wizard 10 Nguyên tắc 20/80 & Tư duy Do Thái',
};

export function SpaceVault({
  state,
  effectiveLevel,
  activeTool,
  showRecovery,
  launchNonce,
  onChangeTool,
  onDismissRecovery,
  onUpdateState,
  onNavigate,
}: {
  state: MindState;
  effectiveLevel: MasteryLevel;
  activeTool: VaultToolId | null;
  showRecovery: boolean;
  launchNonce: number;
  onChangeTool: (tool: VaultToolId | null) => void;
  onDismissRecovery: () => void;
  onUpdateState: (updater: (prev: MindState) => MindState) => void;
  onNavigate: (target: NavTarget) => void;
}) {
  const [filterLevel, setFilterLevel] = useState<0 | 1 | 2 | 3>(0);
  const [filterPurpose, setFilterPurpose] = useState<MethodPurpose | 'all'>('all');

  const filteredMethods = useMemo(() => {
    return VAULT_CATALOG.filter((m) => {
      if (filterLevel !== 0 && m.level !== filterLevel) return false;
      if (filterPurpose !== 'all' && m.purpose !== filterPurpose) return false;
      return true;
    });
  }, [filterLevel, filterPurpose]);

  const water = useMemo(
    () => galpin(state.environment_and_bio.weight_kg || 55),
    [state.environment_and_bio.weight_kg],
  );
  const pb = state.active_playbook;
  const coreMethod = METHODS[pb.core_strategy] ?? METHODS.foundation_recall;
  const bioMethod = METHODS[pb.bio_fix] ?? METHODS.bio_maintain;

  // Embedded Bio-Mind Lab deep-dive view when user opens a calculator / scanner
  if (activeTool) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onChangeTool(null)}
              className="text-xs font-semibold text-brand hover:underline cursor-pointer"
            >
              ← Quay lại danh sách Kho Phương pháp
            </button>
            <h1 className="text-xl sm:text-2xl font-bold text-heading tracking-tight">
              {TOOL_TITLE[activeTool]}
            </h1>
          </div>
          <span className="tag text-xs">Bio-Mind Lab</span>
        </div>

        <Tab6Lab
          state={state}
          onUpdateState={onUpdateState}
          initialSection={activeTool}
          launchNonce={launchNonce}
          embedded
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-heading tracking-tight">Kho Phương pháp</h1>
        <p className="text-sm text-muted">
          Toàn bộ {VAULT_CATALOG.length} công cụ & kỹ thuật chuyên sâu của MindOS — lọc theo <strong>Cấp độ</strong> và <strong>Mục đích</strong> để chọn đúng thứ bạn cần.
        </p>
      </header>

      {/* QUICK RECOVERY PANEL (opened from Intent Launcher #4: "Mệt mỏi / Mất phương hướng") */}
      {showRecovery && (
        <section
          aria-label="Phác đồ 20/80 và Kiểm tra phục hồi nhanh"
          className="card p-5 border-l-4 border-l-warn bg-warn-soft/50 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-warn-soft text-warn flex items-center justify-center shrink-0">
                <IconHeartPulse className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-heading">Kiểm tra phục hồi nhanh & Phác đồ 20/80</h2>
                <p className="text-xs text-body">Khi mệt hoặc mất phương hướng, đừng ép học nặng — rà 3 yếu tố nền này trước.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissRecovery}
              aria-label="Đóng khung phục hồi nhanh"
              className="w-8 h-8 rounded-lg text-muted hover:text-heading hover:bg-card flex items-center justify-center shrink-0 cursor-pointer"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onChangeTool('sleep')}
              className="card-interactive p-3.5 text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-bold text-heading">
                <IconBed className="w-4 h-4 text-ok" />
                Giấc ngủ hiện tại
              </div>
              <div className="text-lg font-bold tabular-nums text-heading">{state.environment_and_bio.sleep_hours}h / đêm</div>
              <div className="text-muted">Mở máy tính chu kỳ 90p & Siesta 26p →</div>
            </button>

            <button
              type="button"
              onClick={() => onChangeTool('nutrition')}
              className="card-interactive p-3.5 text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-bold text-heading">
                <IconDroplet className="w-4 h-4 text-brand" />
                Nước Galpin & Glucose
              </div>
              <div className="text-lg font-bold tabular-nums text-brand">
                {water.ok ? `${water.mlPer20Min} ml / 20p` : `${state.environment_and_bio.water_liters}L / ngày`}
              </div>
              <div className="text-muted">Kiểm tra 6 mẹo chống buồn ngủ →</div>
            </button>

            <button
              type="button"
              onClick={() => onChangeTool('biases')}
              className="card-interactive p-3.5 text-left space-y-1 cursor-pointer"
            >
              <div className="font-bold text-heading">Quét bẫy tâm lý</div>
              <div className="text-lg font-bold tabular-nums text-warn">
                {state.calibration.detected_biases.length} bẫy đang bật
              </div>
              <div className="text-muted">Mở Bộ quét 13 Bẫy Hệ thống 1 vs 2 →</div>
            </button>
          </div>

          <div className="rounded-xl bg-card border border-rule p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5 min-w-0">
              <div className="font-bold text-heading">
                Phác đồ 20/80 đang chạy: <span className="text-brand">{coreMethod.name}</span>
              </div>
              <div className="text-body">Bio-Fix: {bioMethod.name} · Quân Domino: {pb.domino_goal || 'Chưa chốt'}</div>
            </div>
            <button
              type="button"
              onClick={() => onChangeTool('pareto')}
              className="btn-secondary text-xs min-h-[34px] px-3 py-1 shrink-0"
            >
              Mở Wizard 20/80
            </button>
          </div>
        </section>
      )}

      {/* CLEAN FILTER BAR BY LEVEL & PURPOSE */}
      <section aria-label="Bộ lọc Kho Phương pháp" className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-heading">
            <IconFilter className="w-4 h-4 text-brand" />
            Lọc phương pháp ({filteredMethods.length}/{VAULT_CATALOG.length})
          </span>
          {(filterLevel !== 0 || filterPurpose !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFilterLevel(0);
                setFilterPurpose('all');
              }}
              className="text-brand font-semibold hover:underline cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted font-semibold mr-1">Cấp độ:</span>
          {([0, 1, 2, 3] as const).map((lv) => (
            <button
              key={lv}
              type="button"
              aria-pressed={filterLevel === lv}
              onClick={() => setFilterLevel(lv)}
              className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                filterLevel === lv
                  ? 'border-brand bg-brand text-white'
                  : 'border-rule bg-subtle text-body hover:text-heading'
              }`}
            >
              {lv === 0 ? 'Tất cả cấp' : `Cấp ${lv}`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted font-semibold mr-1">Mục đích:</span>
          <button
            type="button"
            aria-pressed={filterPurpose === 'all'}
            onClick={() => setFilterPurpose('all')}
            className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
              filterPurpose === 'all'
                ? 'border-brand bg-brand text-white'
                : 'border-rule bg-subtle text-body hover:text-heading'
            }`}
          >
            Tất cả mục đích
          </button>
          {(Object.keys(METHOD_PURPOSE_LABEL) as MethodPurpose[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={filterPurpose === p}
              onClick={() => setFilterPurpose(p)}
              className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                filterPurpose === p
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-rule bg-subtle text-body hover:border-brand hover:text-heading'
              }`}
            >
              {METHOD_PURPOSE_LABEL[p]}
            </button>
          ))}
        </div>
      </section>

      {/* METHOD VAULT CARDS */}
      {filteredMethods.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          Không tìm thấy phương pháp khớp với bộ lọc hiện tại. Hãy chọn "Đặt lại bộ lọc".
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMethods.map((item) => {
            const isTierMatched = item.level <= effectiveLevel;
            return (
              <article
                key={item.id}
                className="card p-5 flex flex-col gap-3 transition-all duration-200 hover:border-brand hover:shadow-card-hover"
              >
                {/* Mandatory Two Crisp Badges: Level Badge + Purpose Tag */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${LEVEL_BADGE[item.level]}`}>
                    Cấp {item.level}
                  </span>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${PURPOSE_BADGE[item.purpose]}`}>
                    {METHOD_PURPOSE_LABEL[item.purpose]}
                  </span>
                  {isTierMatched && (
                    <span className="ml-auto text-[10px] font-semibold text-ok">Phù hợp ngay</span>
                  )}
                </div>

                <h2 className="text-base font-bold text-heading leading-snug">{item.name}</h2>

                {/* 1-line "Dùng khi nào?" description */}
                <p className="text-xs text-body leading-relaxed flex-1">
                  <strong className="text-heading">Dùng khi nào:</strong> {item.whenToUse}
                </p>

                <div className="text-[11px] text-muted border-t border-rule pt-2.5">{item.scienceNote}</div>

                <button
                  type="button"
                  onClick={() => {
                    if (item.target.space === 'vault' && item.target.vaultTool) {
                      onChangeTool(item.target.vaultTool);
                    } else {
                      onNavigate(item.target);
                    }
                  }}
                  className="btn-secondary text-xs min-h-[38px] w-full justify-between"
                >
                  <span>{item.ctaLabel}</span>
                  <IconArrowRight className="w-4 h-4 text-brand shrink-0" />
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
