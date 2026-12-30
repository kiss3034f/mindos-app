// Local-first persistence (mindos.v2 with automatic V1 -> V2 migration from mindos.v1)
// Compact progress-only snapshots + 400ms debounced writes to prevent UI freezes.
import { defaultState, type MindState } from './schema';
import { migrateV1ToV2 } from './migrate';

export const STORAGE_KEY = 'mindos.v2';
export const LEGACY_STORAGE_KEY = 'mindos.v1';
export const LAST_BACKUP_STORAGE_KEY = 'mindos_last_backup_at_v1';
const MS_PER_DAY = 86_400_000;

export function getLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function recordLastBackupAt(iso: string = new Date().toISOString()): string {
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // ignore private mode / quota errors
  }
  return iso;
}

export function shouldShowBackupNudge(params: {
  state: MindState;
  customSourceCount: number;
  lastBackupAt: string | null;
  now?: Date;
}): boolean {
  const { state, customSourceCount, lastBackupAt, now = new Date() } = params;
  const dc = state.data_collections;
  const activeSessions =
    dc.focus_sessions.length + dc.practice_history.length + dc.seinfeld_streak_dates.length;
  const hasActiveData = activeSessions >= 3 || customSourceCount >= 1;
  if (!hasActiveData) return false;

  const refIso = lastBackupAt || state.meta.created_at;
  if (!refIso) return false;
  const refTime = new Date(refIso).getTime();
  if (!Number.isFinite(refTime)) return false;
  return now.getTime() - refTime >= 7 * MS_PER_DAY;
}

let pendingTimer: number | null = null;
let pendingState: MindState | null = null;

/** Keep ONLY compact user progress/IDs in localStorage (never static question banks). */
export function compactStateForStorage(state: MindState): MindState {
  const dc = state.data_collections;
  return {
    meta: { ...state.meta, version: '2.0', last_updated: new Date().toISOString() },
    settings: { ...state.settings },
    profile: { ...state.profile },
    calibration: { ...state.calibration },
    cognitive_audit: { ...state.cognitive_audit },
    environment_and_bio: { ...state.environment_and_bio },
    active_playbook: { ...state.active_playbook },
    data_collections: {
      error_log_20_80: dc.error_log_20_80,
      spaced_repetition_queue: dc.spaced_repetition_queue,
      two_column_notes: dc.two_column_notes,
      mnemonics_cards: dc.mnemonics_cards,
      sticky_monkey_inbox: dc.sticky_monkey_inbox,
      seinfeld_streak_dates: dc.seinfeld_streak_dates,
      holdout_test_history: dc.holdout_test_history.slice(0, 30),
      mock_exam_history: (dc.mock_exam_history ?? []).slice(0, 30),
      content_reports: dc.content_reports,
      practice_history: dc.practice_history.slice(0, 200),
      focus_sessions: dc.focus_sessions.slice(0, 100),
      weekly_reviews: dc.weekly_reviews,
      kumon_goals: dc.kumon_goals,
      checklists: dc.checklists,
      bias_scan: dc.bias_scan,
      screen_time_log: dc.screen_time_log.slice(-7),
      skill_debt: dc.skill_debt,
      pareto_wizard: dc.pareto_wizard,
      jewish_lab: dc.jewish_lab,
      visualization_log: dc.visualization_log.slice(0, 60),
      visualization_gain: dc.visualization_gain,
      visualization_loss: dc.visualization_loss,
      detox_journal: dc.detox_journal.slice(0, 50),
      // Raw custom source text lives in IndexedDB (never dump full documents into localStorage or Profile JSON export)
      custom_sources: [],
      custom_source_meta: dc.custom_source_meta ?? [],
    },
  };
}

function clearPendingTimer(): void {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}

export function loadState(): MindState {
  const fallback = defaultState();
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const res = migrateV1ToV2(parsed);
      if (res.ok) return res.state;
    }
    const rawV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      const res = migrateV1ToV2(parsed);
      if (res.ok) {
        saveState(res.state);
        return res.state;
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveState(state: MindState): void {
  clearPendingTimer();
  pendingState = null;
  try {
    const compact = compactStateForStorage(state);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Storage quota or private mode; UI remains functional in memory.
  }
}

export function saveStateDebounced(state: MindState, delayMs = 400): void {
  pendingState = state;
  clearPendingTimer();
  pendingTimer = window.setTimeout(() => {
    flushPendingSave();
  }, delayMs);
}

export function flushPendingSave(): void {
  if (!pendingState) {
    clearPendingTimer();
    return;
  }
  const snapshot = pendingState;
  saveState(snapshot);
}

export function clearState(): MindState {
  clearPendingTimer();
  pendingState = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
  return defaultState();
}

export function exportStateJson(state: MindState): string {
  // Never export personal API key into backup JSON by default for safety.
  const sanitized: MindState = {
    ...compactStateForStorage(state),
    settings: { ...state.settings, ai_api_key: '' },
  };
  return JSON.stringify(sanitized, null, 2);
}

export function parseImportedState(raw: string): { ok: true; state: MindState; migratedFrom?: '1.0' } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Tệp không phải JSON hợp lệ. Kiểm tra lại tệp bạn chọn.' };
  }
  return migrateV1ToV2(parsed);
}
