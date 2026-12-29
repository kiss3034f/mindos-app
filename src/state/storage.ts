// Local-first persistence (localStorage key "mindos.v1") + JSON export/import/wipe with schema validation.
import { defaultState, type MindState } from './schema';

export const STORAGE_KEY = 'mindos.v1';

function mergeDeep<T extends Record<string, unknown>>(base: T, patch: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const bv = out[k];
    if (bv && typeof bv === 'object' && !Array.isArray(bv) && v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = mergeDeep(bv as Record<string, unknown>, v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

export function loadState(): MindState {
  const fallback = defaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.meta?.version !== '1.0') return fallback;
    return mergeDeep(fallback as unknown as Record<string, unknown>, parsed) as unknown as MindState;
  } catch {
    return fallback;
  }
}

export function saveState(state: MindState): void {
  try {
    const next: MindState = {
      ...state,
      meta: { ...state.meta, last_updated: new Date().toISOString() },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota or private mode; UI remains functional in memory.
  }
}

export function clearState(): MindState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return defaultState();
}

export function exportStateJson(state: MindState): string {
  // Never export personal API key into backup JSON by default for safety.
  const sanitized: MindState = {
    ...state,
    settings: { ...state.settings, ai_api_key: '' },
  };
  return JSON.stringify(sanitized, null, 2);
}

export function parseImportedState(raw: string): { ok: true; state: MindState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Tệp không phải JSON hợp lệ. Kiểm tra lại tệp bạn chọn.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc tệp không hợp lệ (cần một JSON object).' };
  }
  const obj = parsed as Record<string, unknown>;
  const meta = obj.meta as Record<string, unknown> | undefined;
  if (!meta || meta.version !== '1.0') {
    return { ok: false, error: 'Tệp không đúng chuẩn hồ sơ MindOS v1.0 (thiếu meta.version = "1.0").' };
  }
  if (!obj.profile || !obj.calibration || !obj.data_collections) {
    return { ok: false, error: 'Tệp thiếu các khối dữ liệu cốt lõi (profile / calibration / data_collections).' };
  }
  const merged = mergeDeep(defaultState() as unknown as Record<string, unknown>, obj) as unknown as MindState;
  return { ok: true, state: merged };
}
