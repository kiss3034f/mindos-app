import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { NavTarget, ProgressSubTab, SpaceId, StudySubTab, VaultToolId } from './data/methods';
import type { Track } from './data/types';
import { computeBankStats, getDiagnosticSet, getHoldoutPool, getPracticePoolForSubjects } from './data/questions';
import { inferTrackFromSubjects } from './engine/subjects';
import {
  addCustomSource,
  clearAllCustomSources,
  deleteCustomSource,
  exportSourcesJson,
  importSourcesJson,
  listCustomSources,
  migrateLegacyLocalSources,
  setCustomSourceEnabled,
  toCustomSourceMeta,
} from './services/sourceStore';
import type { GeneratedRecallCard, SourceStudyAction, StoredCustomSource } from './services/sourceRetrieval';
import {
  clearState,
  exportStateJson,
  flushPendingSave,
  loadState,
  parseImportedState,
  recordLastBackupAt,
  saveState,
  saveStateDebounced,
} from './state/storage';
import { buildDemoState, type DemoPresetId } from './data/demoProfiles';
import type { ContentReport, GroundingMode, MindState } from './state/schema';
import { buildPlaybook } from './engine/rules';
import { runWeeklyReview } from './engine/weekly';
import { createCard } from './engine/srs';
import { computeUserLevelProgress, type MasteryLevel } from './engine/progression';
import { normalizeKey, upsertByKey } from './engine/validate';
import { addDaysISO, todayISO, uid } from './engine/time';
import { ToastBanner, TransparencyBanner, type ToastState } from './components/Common';
import { ConsentGate, type ConsentPayload } from './components/ConsentGate';
import { Onboarding } from './components/Onboarding';
import { DataSettingsModal } from './components/DataSettingsModal';
import { SocraticChatDrawer } from './components/SocraticChatDrawer';
import type { ActiveQuestionContext } from './services/byokChatService';
import type { TimerMode } from './tabs/Tab2Focus';
import type { MemTool } from './tabs/Tab4Memory';
import {
  IconChartBar,
  IconFlame,
  IconFolder,
  IconHome,
  IconLayers,
  IconMoon,
  IconPanelLeft,
  IconSettings,
  IconShield,
  IconSteps,
  IconSun,
} from './components/Icons';
import { SpaceToday } from './spaces/SpaceToday';
import { SpaceStudy } from './spaces/SpaceStudy';
import { SpaceProgress } from './spaces/SpaceProgress';
import { SpaceVault } from './spaces/SpaceVault';

type ThemeMode = 'light' | 'dark';
const THEME_KEY = 'mindos.theme';

interface NavItem {
  id: SpaceId;
  label: string;
  mobileLabel: string;
  full: string;
  Icon: ComponentType<{ className?: string }>;
}

const CORE_SPACES: NavItem[] = [
  { id: 'today', label: 'Hôm nay', mobileLabel: 'Hôm nay', full: 'Hôm nay — Trang chủ & Định hướng', Icon: IconHome },
  { id: 'study', label: 'Phòng Học', mobileLabel: 'Phòng Học', full: 'Phòng Học — Tập trung, Luyện đề & Ghi nhớ', Icon: IconSteps },
  { id: 'progress', label: 'Tiến độ & Lỗi sai', mobileLabel: 'Tiến độ', full: 'Tiến độ & Lỗi sai — Bloom, Holdout & Chuỗi', Icon: IconChartBar },
];

const VAULT_SPACE: NavItem = {
  id: 'vault',
  label: 'Kho Phương pháp',
  mobileLabel: 'Phương pháp',
  full: 'Kho Phương pháp — Bio-Mind Lab & Công cụ nâng cao',
  Icon: IconLayers,
};

const ALL_SPACES: NavItem[] = [...CORE_SPACES, VAULT_SPACE];

function readInitialTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function App() {
  const [state, setState] = useState<MindState>(() => loadState());
  const [activeSpace, setActiveSpace] = useState<SpaceId>('today');
  const [studySubTab, setStudySubTab] = useState<StudySubTab>('focus');
  const [progressSubTab, setProgressSubTab] = useState<ProgressSubTab>('overview');
  const [vaultTool, setVaultTool] = useState<VaultToolId | null>(null);
  const [vaultRecovery, setVaultRecovery] = useState(false);

  // Launch presets pushed from Hôm nay / Intent Launcher / Method Vault
  const [launchNonce, setLaunchNonce] = useState(0);
  const [focusPreset, setFocusPreset] = useState<TimerMode | undefined>(undefined);
  const [focusDistractionFree, setFocusDistractionFree] = useState(false);
  const [focusOpenZanshin, setFocusOpenZanshin] = useState(false);
  const [memoryTool, setMemoryTool] = useState<MemTool | undefined>(undefined);
  const [practiceMode, setPracticeMode] = useState<'room4' | 'pretest' | 'custom' | undefined>(undefined);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState<ActiveQuestionContext | null>(null);
  const [examActive, setExamActive] = useState(false);
  const [customSources, setCustomSources] = useState<StoredCustomSource[]>([]);
  const [externalActionRequest, setExternalActionRequest] = useState<{ action: SourceStudyAction; nonce: number } | null>(null);
  const [openByokSettingsNonce, setOpenByokSettingsNonce] = useState(0);
  const [toast, setToast] = useState<ToastState>(null);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const notify = (message: string, tone: 'ok' | 'info' | 'warn' = 'ok') => {
    setToast({ message, tone });
  };

  const handleQuickBackup = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-profile-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    recordLastBackupAt();
    notify('Đã tải bản sao lưu hồ sơ (.json) — API Key không nằm trong tệp.', 'ok');
  };

  // Load & migrate Custom Sources from IndexedDB (mindos_custom_sources_db) on startup
  useEffect(() => {
    let alive = true;
    (async () => {
      const legacy = state.data_collections.custom_sources ?? [];
      const loaded = legacy.length > 0 ? await migrateLegacyLocalSources(legacy) : await listCustomSources();
      if (!alive) return;
      setCustomSources(loaded);
      const nextMeta = loaded.map(toCustomSourceMeta);
      if (legacy.length > 0 || (state.data_collections.custom_source_meta?.length ?? 0) !== nextMeta.length) {
        setState((prev) => ({
          ...prev,
          data_collections: {
            ...prev.data_collections,
            custom_sources: [],
            custom_source_meta: nextMeta,
          },
        }));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncSourcesMeta = (rows: StoredCustomSource[]) => {
    setCustomSources(rows);
    updateState((prev) => ({
      ...prev,
      data_collections: {
        ...prev.data_collections,
        custom_sources: [],
        custom_source_meta: rows.map(toCustomSourceMeta),
      },
    }), true);
  };

  const handleAddSource = async (input: {
    title: string;
    subjectTag: string;
    kind: StoredCustomSource['kind'];
    sourceFormat?: StoredCustomSource['sourceFormat'];
    fileName?: string;
    rawText: string;
  }) => {
    await addCustomSource({ ...input, enabled: true });
    const rows = await listCustomSources();
    syncSourcesMeta(rows);
    notify(`Đã chia đoạn & lưu "${input.title}" vào IndexedDB.`, 'ok');
  };

  const handleToggleSource = async (id: string, enabled: boolean) => {
    await setCustomSourceEnabled(id, enabled);
    const rows = await listCustomSources();
    syncSourcesMeta(rows);
  };

  const handleDeleteSource = async (id: string) => {
    await deleteCustomSource(id);
    const rows = await listCustomSources();
    syncSourcesMeta(rows);
    notify('Đã xóa nguồn khỏi IndexedDB.', 'info');
  };

  const handleExportSources = () => {
    const json = exportSourcesJson(customSources);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-sources-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Đã xuất kho nguồn cá nhân (.json) tách biệt khỏi hồ sơ.', 'ok');
  };

  const handleImportSources = async (raw: string) => {
    const rows = await importSourcesJson(raw);
    syncSourcesMeta(rows);
  };

  const handleSaveRecallCards = (cards: GeneratedRecallCard[]) => {
    updateState((prev) => {
      let nextSrs = prev.data_collections.spaced_repetition_queue;
      for (const c of cards) {
        const card = createCard({ front: c.front, back: c.back, source: 'recall' });
        nextSrs = upsertByKey(nextSrs, card).list;
      }
      return {
        ...prev,
        data_collections: { ...prev.data_collections, spaced_repetition_queue: nextSrs },
      };
    }, true);
    notify(`Đã lưu ${cards.length} thẻ Active Recall vào hàng đợi Ebbinghaus (+24 giờ).`, 'ok');
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0B1120' : '#F6F8FB');
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const bankStats = useMemo(() => computeBankStats(), []);
  const levelProgress = useMemo(() => computeUserLevelProgress(state), [state]);
  const previewAllLevels = Boolean(state.settings.preview_all_levels);
  const effectiveLevel: MasteryLevel = previewAllLevels ? 3 : levelProgress.level;

  const lastPersistedRef = useRef<MindState>(state);

  // Debounced persistence (400ms) only for unsaved user changes
  useEffect(() => {
    document.documentElement.style.setProperty('--font-scale', String(state.settings.font_scale));
    document.documentElement.classList.toggle('reduce-motion', state.settings.reduce_motion);
    if (state === lastPersistedRef.current) return;
    lastPersistedRef.current = state;
    saveStateDebounced(state, 400);
  }, [state]);

  useEffect(() => {
    const flush = () => flushPendingSave();
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
      flushPendingSave();
    };
  }, []);

  const currentStreak = useMemo(() => {
    const today = todayISO();
    const set = new Set(state.data_collections.seinfeld_streak_dates);
    let c = 0;
    let d = today;
    while (set.has(d)) {
      c++;
      d = addDaysISO(d, -1);
    }
    return c;
  }, [state.data_collections.seinfeld_streak_dates]);

  const updateState = (updater: (prev: MindState) => MindState, immediate = false) => {
    setState((prev) => {
      const next = updater(prev);
      if (immediate) {
        lastPersistedRef.current = next;
        saveState(next);
      }
      return next;
    });
  };

  const navigateTo = (target: NavTarget) => {
    setActiveSpace(target.space);
    if (target.space === 'study') {
      if (target.studySubTab) setStudySubTab(target.studySubTab);
      if (target.focusPreset !== undefined) setFocusPreset(target.focusPreset);
      setFocusDistractionFree(Boolean(target.distractionFree));
      setFocusOpenZanshin(Boolean(target.openZanshin));
      if (target.memoryTool !== undefined) setMemoryTool(target.memoryTool);
      if (target.practiceMode !== undefined) setPracticeMode(target.practiceMode);
      setLaunchNonce((n) => n + 1);
    } else if (target.space === 'progress') {
      if (target.progressSubTab) setProgressSubTab(target.progressSubTab);
    } else if (target.space === 'vault') {
      if (target.vaultTool !== undefined) setVaultTool(target.vaultTool);
      setVaultRecovery(Boolean(target.vaultRecovery));
      if (target.vaultTool) setLaunchNonce((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const selectSpaceFromNav = (id: SpaceId) => {
    if (id === 'vault') {
      setVaultTool(null);
      setVaultRecovery(false);
    }
    setActiveSpace(id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLoadDemo = (presetId: DemoPresetId) => {
    const demo = buildDemoState(presetId);
    lastPersistedRef.current = demo;
    saveState(demo);
    setState(demo);
    setActiveSpace('today');
    notify('Đã tải Hồ sơ mẫu — bạn có thể khám phá ngay 4 không gian học tập.', 'ok');
  };

  const handleAcceptConsent = (payload: ConsentPayload) => {
    updateState((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        consent_accepted: true,
        age_confirmed_13plus: payload.age_confirmed_13plus,
        guardian_ack_under16: payload.guardian_ack_under16,
      },
      profile: { ...prev.profile, age_band: payload.age_band },
    }), true);
  };

  const handleImportFromConsent = (raw: string) => {
    const res = parseImportedState(raw);
    if (!res.ok) throw new Error(res.error);
    lastPersistedRef.current = res.state;
    saveState(res.state);
    setState(res.state);
    setActiveSpace('today');
    notify(res.migratedFrom === '1.0' ? 'Đã nhập & nâng cấp hồ sơ v1.0 lên v2.0.' : 'Đã nhập hồ sơ MindOS thành công.', 'ok');
  };

  const handleCompleteOnboarding = (draft: MindState) => {
    const pb = buildPlaybook(draft);
    const track = (draft.profile.track as Track) || 'THPT_TLH';
    const diagPool = getDiagnosticSet(track);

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

    const nextState: MindState = {
      ...draft,
      settings: { ...draft.settings, quick_start_dismissed: false },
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
        custom_sources: [],
      },
    };
    const seededSources = draft.data_collections.custom_sources ?? [];
    if (seededSources.length > 0) {
      void migrateLegacyLocalSources(seededSources).then((rows) => {
        setCustomSources(rows);
        setState((prev) => ({
          ...prev,
          data_collections: {
            ...prev.data_collections,
            custom_sources: [],
            custom_source_meta: rows.map(toCustomSourceMeta),
          },
        }));
      });
    }
    lastPersistedRef.current = nextState;
    saveState(nextState);
    setState(nextState);
    setActiveSpace('today');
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

  const activeTrack: Track = (state.profile.track as Track) || 'THPT_TLH';
  const practicePool = useMemo(
    () => getPracticePoolForSubjects(activeTrack, state.profile.selected_subjects),
    [activeTrack, state.profile.selected_subjects],
  );
  const holdoutPool = useMemo(() => getHoldoutPool(activeTrack), [activeTrack]);
  const currentSpaceMeta = ALL_SPACES.find((s) => s.id === activeSpace) ?? CORE_SPACES[0];
  const groundingMode: GroundingMode = state.settings.grounding_mode ?? 'combined';
  const includeMindosKb = state.settings.include_mindos_kb ?? true;
  const enabledSourceCount = useMemo(() => customSources.filter((s) => s.enabled).length, [customSources]);

  const chatContextTab = activeSpace === 'study' && studySubTab === 'practice' ? 'practice' : activeSpace;

  if (!state.meta.consent_accepted) {
    return (
      <div className="min-h-screen bg-canvas text-body flex flex-col">
        <TransparencyBanner />
        <ConsentGate onAccept={handleAcceptConsent} onImport={handleImportFromConsent} onLoadDemo={handleLoadDemo} />
      </div>
    );
  }

  if (!state.meta.onboarding_done) {
    return (
      <div className="min-h-screen bg-canvas text-body flex flex-col">
        <TransparencyBanner />
        <Onboarding
          initialState={state}
          getDiagnosticQuestions={getDiagnosticSet}
          onComplete={handleCompleteOnboarding}
        />
      </div>
    );
  }

  const renderSidebarBtn = (item: NavItem) => {
    const active = activeSpace === item.id;
    const Icon = item.Icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => selectSpaceFromNav(item.id)}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        title={item.full}
        className={`relative w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-all duration-200 cursor-pointer ${
          sidebarCollapsed ? 'justify-center px-0' : 'text-left'
        } ${
          active
            ? 'bg-brand-soft text-brand font-semibold'
            : 'text-body font-medium hover:bg-subtle hover:text-heading'
        }`}
      >
        {active && !sidebarCollapsed && (
          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-brand" aria-hidden="true" />
        )}
        <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-brand' : 'text-muted'}`} />
        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-canvas text-body flex">
      {/* Desktop Collapsible Left Sidebar — Strictly 3 Core Spaces + 1 Separated Method Vault */}
      <aside
        className={`hidden lg:flex lg:flex-col sticky top-0 h-screen shrink-0 bg-sidebar border-r border-rule transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[240px]'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b border-rule space-y-3">
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} gap-2`}>
            <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'hidden' : ''}`}>
              <div
                className="w-9 h-9 rounded-xl text-white font-bold text-base flex items-center justify-center shrink-0 shadow-sm"
                style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-primary-end))' }}
              >
                M
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold text-heading leading-tight tracking-tight truncate">MindOS</div>
                <div className="text-[11px] text-muted truncate">Cấp {levelProgress.level} · {levelProgress.progressPct}%</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              title={sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
              className="w-8 h-8 rounded-lg border border-rule bg-subtle text-body hover:text-heading hover:border-brand flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <IconPanelLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Theme Switcher inside Sidebar Header */}
          {!sidebarCollapsed ? (
            <div
              role="group"
              aria-label="Chế độ giao diện"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-rule"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  theme === 'light' ? 'bg-card text-heading shadow-card' : 'text-muted hover:text-heading'
                }`}
              >
                <IconSun className="w-3.5 h-3.5" />
                Sáng
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  theme === 'dark' ? 'bg-card text-heading shadow-card' : 'text-muted hover:text-heading'
                }`}
              >
                <IconMoon className="w-3.5 h-3.5" />
                Tối
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label="Chuyển giao diện Sáng / Tối"
              title={theme === 'light' ? 'Chuyển sang giao diện Tối' : 'Chuyển sang giao diện Sáng'}
              className="w-full h-9 rounded-xl bg-subtle border border-rule text-heading hover:border-brand flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'light' ? <IconMoon className="w-4 h-4" /> : <IconSun className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Navigation Links: 3 Core Spaces at top, Method Vault separated at bottom */}
        <nav aria-label="4 không gian làm việc" className="flex-1 flex flex-col overflow-y-auto p-3">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                Không gian chính
              </div>
            )}
            {CORE_SPACES.map(renderSidebarBtn)}
          </div>

          <div className="mt-auto pt-3 border-t border-rule space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                Mở rộng
              </div>
            )}
            {renderSidebarBtn(VAULT_SPACE)}
            <button
              type="button"
              onClick={() => navigateTo({ space: 'study', studySubTab: 'sources' })}
              aria-label="Kho Nguồn cá nhân"
              title="Kho Nguồn cá nhân (IndexedDB · NotebookLM)"
              className={`w-full flex items-center gap-3 px-3 py-2 text-xs rounded-xl transition-all duration-200 cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'text-left'
              } ${
                activeSpace === 'study' && studySubTab === 'sources'
                  ? 'bg-brand-soft text-brand font-semibold'
                  : 'text-body font-medium hover:bg-subtle hover:text-heading'
              }`}
            >
              <IconFolder className="w-4 h-4 shrink-0 text-muted" />
              {!sidebarCollapsed && (
                <>
                  <span className="truncate flex-1">Kho Nguồn cá nhân</span>
                  {enabledSourceCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold tabular-nums">
                      {enabledSourceCount}
                    </span>
                  )}
                </>
              )}
            </button>
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-rule">
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-xl bg-ok-soft text-ok text-xs font-semibold ${
              sidebarCollapsed ? 'justify-center px-0' : ''
            }`}
            title="Dữ liệu lưu 100% cục bộ trên trình duyệt"
          >
            <IconShield className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">100% Cục bộ · An toàn</span>}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-30 bg-card border-b border-rule px-4 sm:px-6 h-14 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="lg:hidden w-8 h-8 rounded-lg text-white font-bold text-sm flex items-center justify-center shrink-0"
              style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-primary-end))' }}
              aria-hidden="true"
            >
              M
            </div>
            <span className="text-sm font-bold text-heading truncate">{currentSpaceMeta.full}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo({ space: 'progress', progressSubTab: 'streak' })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-ok-soft text-ok text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
              title="Chuỗi ngày học liên tiếp (Seinfeld)"
            >
              <IconFlame className="w-3.5 h-3.5" />
              <span className="tabular-nums">{currentStreak} ngày</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label="Chuyển giao diện Sáng / Tối"
              className="lg:hidden w-9 h-9 rounded-xl border border-rule bg-subtle text-heading flex items-center justify-center cursor-pointer"
            >
              {theme === 'light' ? <IconMoon className="w-4 h-4" /> : <IconSun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Cài đặt & Dữ liệu"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-rule bg-subtle text-heading hover:border-brand hover:bg-card text-xs font-semibold transition-colors cursor-pointer"
            >
              <IconSettings className="w-4 h-4 text-muted" />
              <span className="hidden sm:inline">Cài đặt & Dữ liệu</span>
            </button>
          </div>
        </header>

        <TransparencyBanner />

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {activeSpace === 'today' && (
            <SpaceToday
              state={state}
              customSourceCount={customSources.length}
              onUpdateState={updateState}
              onNavigate={navigateTo}
              onQuickBackup={handleQuickBackup}
              onNotify={notify}
            />
          )}

          {activeSpace === 'study' && (
            <SpaceStudy
              state={state}
              practicePool={practicePool}
              activeSubTab={studySubTab}
              onChangeSubTab={setStudySubTab}
              effectiveLevel={effectiveLevel}
              previewAllLevels={previewAllLevels}
              focusPreset={focusPreset}
              focusDistractionFree={focusDistractionFree}
              focusOpenZanshin={focusOpenZanshin}
              memoryTool={memoryTool}
              practiceMode={practiceMode}
              launchNonce={launchNonce}
              sources={customSources}
              includeMindosKb={includeMindosKb}
              onAddSource={handleAddSource}
              onToggleSource={handleToggleSource}
              onDeleteSource={handleDeleteSource}
              onToggleMindosKb={(enabled) =>
                updateState((prev) => ({ ...prev, settings: { ...prev.settings, include_mindos_kb: enabled } }), true)
              }
              onExportSources={handleExportSources}
              onImportSources={handleImportSources}
              onRunStudyAction={(action) => setExternalActionRequest({ action, nonce: Date.now() })}
              onOpenByokSettings={() => setOpenByokSettingsNonce((n) => n + 1)}
              onUpdateState={updateState}
              onReportError={handleReportError}
              onActiveQuestionChange={setActiveQuestion}
              onExamActiveChange={setExamActive}
              onEnablePreviewAll={() => {
                updateState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, preview_all_levels: true },
                }), true);
                notify('Đã bật chế độ xem trước mọi cấp độ.', 'info');
              }}
              onNotify={notify}
            />
          )}

          {activeSpace === 'progress' && (
            <SpaceProgress
              state={state}
              holdoutPool={holdoutPool}
              bankStats={bankStats}
              activeSubTab={progressSubTab}
              onChangeSubTab={setProgressSubTab}
              onUpdateState={updateState}
              onReportError={handleReportError}
              onRunWeeklyReview={() => {
                setState((prev) => runWeeklyReview(prev).nextState);
                notify('Đã cập nhật đánh giá chu kỳ 7 ngày & trọng số phác đồ.', 'ok');
              }}
              onRestartOnboarding={() =>
                setState((prev) => ({ ...prev, meta: { ...prev.meta, onboarding_done: false } }))
              }
              onNavigate={navigateTo}
              onNotify={notify}
            />
          )}

          {activeSpace === 'vault' && (
            <SpaceVault
              state={state}
              effectiveLevel={effectiveLevel}
              activeTool={vaultTool}
              showRecovery={vaultRecovery}
              launchNonce={launchNonce}
              onChangeTool={(tool) => {
                setVaultTool(tool);
                if (tool) setLaunchNonce((n) => n + 1);
              }}
              onDismissRecovery={() => setVaultRecovery(false)}
              onUpdateState={updateState}
              onNavigate={navigateTo}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar — Strictly 4 clean items */}
      <nav
        aria-label="Điều hướng chính trên di động"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card border-t border-rule grid grid-cols-4 no-print"
      >
        {ALL_SPACES.map((item) => {
          const active = activeSpace === item.id;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSpaceFromNav(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[11px] leading-tight cursor-pointer transition-colors ${
                active ? 'text-brand font-semibold' : 'text-muted font-medium'
              }`}
            >
              {active && <span className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-brand" aria-hidden="true" />}
              <span className={`p-1 rounded-lg ${active ? 'bg-brand-soft' : ''}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span className="truncate max-w-full">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {settingsOpen && (
        <DataSettingsModal
          state={state}
          stats={bankStats}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={(patch) =>
            setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
          }
          onUpdateSubjects={(nextSubjects) =>
            updateState((prev) => ({
              ...prev,
              profile: {
                ...prev.profile,
                selected_subjects: nextSubjects,
                track: inferTrackFromSubjects(nextSubjects, prev.profile.track || 'THPT_TLH'),
              },
            }), true)
          }
          onExportSources={handleExportSources}
          onImportState={(next) => {
            lastPersistedRef.current = next;
            saveState(next);
            setState(next);
            setActiveSpace('today');
            setSettingsOpen(false);
            notify('Đã nhập hồ sơ MindOS thành công.', 'ok');
          }}
          onWipeAll={() => {
            void clearAllCustomSources();
            setCustomSources([]);
            const wiped = clearState();
            lastPersistedRef.current = wiped;
            setState(wiped);
            setActiveSpace('today');
            setSettingsOpen(false);
            notify('Đã xóa vĩnh viễn toàn bộ dữ liệu cục bộ.', 'warn');
          }}
        />
      )}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <SocraticChatDrawer
        state={state}
        activeTab={chatContextTab}
        activeQuestion={chatContextTab === 'practice' ? activeQuestion : null}
        sources={customSources}
        groundingMode={groundingMode}
        includeMindosKb={includeMindosKb}
        externalActionRequest={externalActionRequest}
        openSettingsNonce={openByokSettingsNonce}
        lockedForExam={examActive}
        onChangeGroundingMode={(mode) =>
          updateState((prev) => ({ ...prev, settings: { ...prev.settings, grounding_mode: mode } }), true)
        }
        onToggleSource={handleToggleSource}
        onToggleMindosKb={(enabled) =>
          updateState((prev) => ({ ...prev, settings: { ...prev.settings, include_mindos_kb: enabled } }), true)
        }
        onOpenSourceStudio={() => navigateTo({ space: 'study', studySubTab: 'sources' })}
        onOpenAiLearningPanel={() => navigateTo({ space: 'progress', progressSubTab: 'ai_memory' })}
        onSaveRecallCards={handleSaveRecallCards}
      />
    </div>
  );
}

export default App;
