import { useEffect, useMemo, useState } from 'react';
import type { TabId } from './data/methods';
import type { Track } from './data/types';
import { computeBankStats, getDiagnosticSet, getHoldoutPool, getPracticePool } from './data/questions';
import { clearState, loadState, parseImportedState, saveState } from './state/storage';
import type { ContentReport, MindState } from './state/schema';
import { buildPlaybook } from './engine/rules';
import { runWeeklyReview } from './engine/weekly';
import { createCard } from './engine/srs';
import { normalizeKey, upsertByKey } from './engine/validate';
import { todayISO, uid } from './engine/time';
import { ToastBanner, TransparencyBanner, type ToastState } from './components/Common';
import { ConsentGate, type ConsentPayload } from './components/ConsentGate';
import { Onboarding } from './components/Onboarding';
import { DataSettingsModal } from './components/DataSettingsModal';
import { Tab1Profile } from './tabs/Tab1Profile';
import { Tab2Focus } from './tabs/Tab2Focus';
import { Tab3Practice } from './tabs/Tab3Practice';
import { Tab4Memory } from './tabs/Tab4Memory';
import { Tab5Errors } from './tabs/Tab5Errors';
import { Tab6Lab } from './tabs/Tab6Lab';

const TABS: { id: TabId; short: string; full: string }[] = [
  { id: 'profile', short: '1. Hồ sơ & 20/80', full: 'Hồ sơ & Phác đồ 20/80' },
  { id: 'focus', short: '2. Trạm Tập trung', full: 'Trạm Tập trung & Time Blocking' },
  { id: 'practice', short: '3. Phòng 4 bước', full: 'Phòng Thực hành Đọc đề – Feynman – Chavruta' },
  { id: 'memory', short: '4. Xưởng Ghi nhớ', full: 'Xưởng Ghi nhớ & Nén dữ liệu' },
  { id: 'errors', short: '5. Sổ Lỗi & Holdout', full: 'Sổ Lỗi Sai 20/80 & Kiểm chứng Holdout 20%' },
  { id: 'lab', short: '6. Bio-Mind Lab', full: 'Tối ưu Phần cứng & Tâm lý (Bio-Mind Lab)' },
];

export function App() {
  const [state, setState] = useState<MindState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const notify = (message: string, tone: 'ok' | 'info' | 'warn' = 'ok') => {
    setToast({ message, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const bankStats = useMemo(() => computeBankStats(), []);

  // Persist to localStorage & apply accessibility preferences
  useEffect(() => {
    saveState(state);
    document.documentElement.style.setProperty('--font-scale', String(state.settings.font_scale));
    document.documentElement.classList.toggle('reduce-motion', state.settings.reduce_motion);
  }, [state]);

  const updateState = (updater: (prev: MindState) => MindState) => {
    setState((prev) => updater(prev));
  };

  const handleAcceptConsent = (payload: ConsentPayload) => {
    setState((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        consent_accepted: true,
        age_confirmed_13plus: payload.age_confirmed_13plus,
        guardian_ack_under16: payload.guardian_ack_under16,
      },
      profile: { ...prev.profile, age_band: payload.age_band },
    }));
  };

  const handleImportFromConsent = (raw: string) => {
    const res = parseImportedState(raw);
    if (!res.ok) throw new Error(res.error);
    setState(res.state);
    setActiveTab('profile');
    notify(res.migratedFrom === '1.0' ? 'Đã nhập & nâng cấp hồ sơ v1.0 lên v2.0.' : 'Đã nhập hồ sơ MindOS thành công.', 'ok');
  };

  const handleCompleteOnboarding = (draft: MindState) => {
    const pb = buildPlaybook(draft);
    const track = (draft.profile.track as Track) || 'THPT_TLH';
    const diagPool = getDiagnosticSet(track);

    // Seed Error Log 20/80 + Ebbinghaus SRS from diagnostic wrong / unsure answers
    let nextErrors = draft.data_collections.error_log_20_80;
    let nextSrs = draft.data_collections.spaced_repetition_queue;
    for (const ans of draft.calibration.diagnostic_answers) {
      if (!ans.correct || ans.unsure) {
        const q = diagPool.find((x) => x.id === ans.question_id);
        if (!q) continue;
        const key = normalizeKey(q.id + ' ' + q.topic);
        const card = createCard({
          front: `[Chẩn đoán · ${q.topic}] ${q.stem.slice(0, 130)}`,
          back: `${q.options[q.answer_index]} — ${q.explanation}`,
          source: 'error',
        });
        nextSrs = upsertByKey(nextSrs, card).list;
        nextErrors = upsertByKey(
          nextErrors,
          {
            id: uid('err'),
            key,
            question_id: q.id,
            text: `[Chẩn đoán] ${q.topic}: ${q.stem.slice(0, 100)}`,
            topic: q.topic,
            track,
            bloom_level: q.bloom_level,
            root_cause: q.bloom_level === 1 ? 'foundation' : 'reasoning',
            origin: 'diagnostic',
            unsure: ans.unsure,
            note: q.explanation,
            occurrences: 1,
            created_at: new Date().toISOString(),
            last_seen_at: new Date().toISOString(),
            srs_card_id: card.id,
            resolved: false,
          },
          (ex) => ({ ...ex, occurrences: ex.occurrences + 1, last_seen_at: new Date().toISOString(), resolved: false }),
        ).list;
      }
    }

    setState({
      ...draft,
      calibration: { ...draft.calibration, detected_biases: pb.detected_biases },
      active_playbook: {
        ...draft.active_playbook,
        domino_goal: draft.active_playbook.domino_goal || `${draft.profile.grade_or_context || track} → Mục tiêu ${draft.profile.target_score}`,
        core_strategy: pb.core_strategy,
        execution_techniques: pb.execution_techniques,
        bio_fix: pb.bio_fix,
        daily_input_kpi: pb.daily_input_kpi,
        weekly_output_kpi: pb.weekly_output_kpi,
        why_recommended: pb.why_recommended,
        alerts: pb.alerts,
        generated_at: new Date().toISOString(),
        cycle_start: todayISO(),
      },
      data_collections: {
        ...draft.data_collections,
        error_log_20_80: nextErrors,
        spaced_repetition_queue: nextSrs,
      },
    });
    setActiveTab('profile');
  };

  const handleReportError = (report: ContentReport) => {
    setState((prev) => ({
      ...prev,
      data_collections: {
        ...prev.data_collections,
        content_reports: [report, ...prev.data_collections.content_reports],
      },
    }));
  };

  if (!state.meta.consent_accepted) {
    return (
      <>
        <TransparencyBanner />
        <ConsentGate onAccept={handleAcceptConsent} onImport={handleImportFromConsent} />
      </>
    );
  }

  if (!state.meta.onboarding_done) {
    return (
      <>
        <TransparencyBanner />
        <Onboarding
          initialState={state}
          getDiagnosticQuestions={getDiagnosticSet}
          onComplete={handleCompleteOnboarding}
        />
      </>
    );
  }

  const activeTrack: Track = (state.profile.track as Track) || 'THPT_TLH';
  const practicePool = getPracticePool(activeTrack);
  const holdoutPool = getHoldoutPool(activeTrack);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <TransparencyBanner />

      <div className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto">
        {/* Left Navigation Rail (Desktop) / Horizontal Scroll Tabs (Mobile) */}
        <aside className="lg:w-64 lg:shrink-0 border-b lg:border-b-0 lg:border-r border-rule bg-paper no-print">
          <div className="p-4 border-b border-rule flex items-center justify-between lg:block">
            <div>
              <div className="text-lg font-bold tracking-tight">MindOS</div>
              <div className="text-xs text-coal">Hệ điều hành Tư duy 4 tầng</div>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="btn-ghost text-xs min-h-[36px] px-3 py-1 lg:mt-3 lg:w-full"
            >
              Cài đặt & Dữ liệu
            </button>
          </div>

          <nav aria-label="6 không gian làm việc" className="flex lg:flex-col overflow-x-auto lg:overflow-visible p-2 gap-1">
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`text-left px-3 py-2.5 text-sm font-semibold whitespace-nowrap lg:whitespace-normal border-l-4 transition-colors cursor-pointer ${
                    active
                      ? 'border-cobalt bg-cobalt-soft text-ink'
                      : 'border-transparent text-coal hover:bg-mist hover:text-ink'
                  }`}
                >
                  {t.short}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {activeTab === 'profile' && (
            <Tab1Profile
              state={state}
              onUpdateState={updateState}
              onRunWeeklyReview={() => {
                setState((prev) => runWeeklyReview(prev).nextState);
                notify('Đã cập nhật đánh giá chu kỳ 7 ngày & trọng số phác đồ.', 'ok');
              }}
              onRestartOnboarding={() =>
                setState((prev) => ({ ...prev, meta: { ...prev.meta, onboarding_done: false } }))
              }
              onGoTab={setActiveTab}
              onNotify={notify}
            />
          )}
          {activeTab === 'focus' && <Tab2Focus state={state} onUpdateState={updateState} />}
          {activeTab === 'practice' && (
            <Tab3Practice
              state={state}
              practicePool={practicePool}
              onUpdateState={updateState}
              onReportError={handleReportError}
            />
          )}
          {activeTab === 'memory' && <Tab4Memory state={state} onUpdateState={updateState} />}
          {activeTab === 'errors' && (
            <Tab5Errors
              state={state}
              holdoutPool={holdoutPool}
              onUpdateState={updateState}
              onReportError={handleReportError}
            />
          )}
          {activeTab === 'lab' && <Tab6Lab state={state} onUpdateState={updateState} />}
        </main>
      </div>

      {settingsOpen && (
        <DataSettingsModal
          state={state}
          stats={bankStats}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={(patch) =>
            setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
          }
          onImportState={(next) => {
            setState(next);
            setActiveTab('profile');
            setSettingsOpen(false);
            notify('Đã nhập hồ sơ MindOS thành công.', 'ok');
          }}
          onWipeAll={() => {
            setState(clearState());
            setActiveTab('profile');
            setSettingsOpen(false);
            notify('Đã xóa vĩnh viễn toàn bộ dữ liệu cục bộ.', 'warn');
          }}
        />
      )}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
