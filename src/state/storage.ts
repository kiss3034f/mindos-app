// Local-first persistence (mindos.v2 with automatic V1 -> V2 migration from mindos.v1)
// plus JSON export/import/wipe with strict schema validation.
import { defaultState, type MindState } from './schema';
import { migrateV1ToV2 } from './migrate';

export const STORAGE_KEY = 'mindos.v2';
export const LEGACY_STORAGE_KEY = 'mindos.v1';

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
  try {
    const next: MindState = {
      ...state,
      meta: { ...state.meta, version: '2.0', last_updated: new Date().toISOString() },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota or private mode; UI remains functional in memory.
  }
}

export function clearState(): MindState {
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
    ...state,
    meta: { ...state.meta, version: '2.0' },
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
