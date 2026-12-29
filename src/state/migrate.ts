// Safe V1 -> V2 schema migration and sanitized deep validation.
import { defaultState, type MindState } from './schema';
import { defaultSubjectsForTrack } from '../engine/subjects';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const DATA_COLLECTION_ARRAYS = [
  'error_log_20_80',
  'spaced_repetition_queue',
  'two_column_notes',
  'mnemonics_cards',
  'sticky_monkey_inbox',
  'seinfeld_streak_dates',
  'holdout_test_history',
  'content_reports',
  'practice_history',
  'focus_sessions',
  'weekly_reviews',
  'kumon_goals',
  'screen_time_log',
  'skill_debt',
  'visualization_log',
  'detox_journal',
  'custom_sources',
  'custom_source_meta',
] as const;

const ENV_ARRAYS = [
  'fixed_schedule',
  'free_long_slots',
  'free_micro_slots',
  'distraction_triggers',
] as const;

const PLAYBOOK_ARRAYS = [
  'execution_techniques',
  'zanshin_ritual',
  'why_recommended',
  'alerts',
  'sprint_days',
] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function safeMergeDeep<T extends Record<string, unknown>>(base: T, patch: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (FORBIDDEN_KEYS.has(k) || v === undefined) continue;
    const bv = out[k];
    if (isPlainObject(bv) && isPlainObject(v)) {
      out[k] = safeMergeDeep(bv, v);
    } else if (bv !== undefined && Array.isArray(bv) && !Array.isArray(v)) {
      // Preserve default array rather than allowing non-array corruption.
      continue;
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

export type MigrateResult =
  | { ok: true; state: MindState; migratedFrom?: '1.0' }
  | { ok: false; error: string };

function validateArraySection(
  obj: Record<string, unknown>,
  sectionName: string,
  keys: readonly string[],
): string | null {
  const section = obj[sectionName];
  if (!isPlainObject(section)) return null;
  for (const key of keys) {
    if (key in section && section[key] !== undefined && !Array.isArray(section[key])) {
      return `Trường "${sectionName}.${key}" bị hỏng định dạng (cần là mảng).`;
    }
  }
  return null;
}

export function migrateV1ToV2(raw: unknown): MigrateResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Cấu trúc tệp không hợp lệ (cần một JSON object).' };
  }

  const meta = raw.meta;
  if (!isPlainObject(meta)) {
    return { ok: false, error: 'Tệp thiếu thông tin phiên bản (meta.version).' };
  }
  const version = meta.version;
  if (version !== '1.0' && version !== '2.0') {
    return {
      ok: false,
      error: `Phiên bản hồ sơ "${String(version)}" chưa được hỗ trợ (cần MindOS v1.0 hoặc v2.0).`,
    };
  }

  if (!isPlainObject(raw.profile) || !isPlainObject(raw.calibration) || !isPlainObject(raw.data_collections)) {
    return {
      ok: false,
      error: 'Tệp thiếu các khối dữ liệu cốt lõi (profile / calibration / data_collections).',
    };
  }

  const dcErr = validateArraySection(raw, 'data_collections', DATA_COLLECTION_ARRAYS);
  if (dcErr) return { ok: false, error: dcErr };
  const envErr = validateArraySection(raw, 'environment_and_bio', ENV_ARRAYS);
  if (envErr) return { ok: false, error: envErr };
  const pbErr = validateArraySection(raw, 'active_playbook', PLAYBOOK_ARRAYS);
  if (pbErr) return { ok: false, error: pbErr };

  const cal = raw.calibration;
  if ('detected_biases' in cal && cal.detected_biases !== undefined && !Array.isArray(cal.detected_biases)) {
    return { ok: false, error: 'Trường "calibration.detected_biases" bị hỏng định dạng (cần là mảng).' };
  }
  if ('diagnostic_answers' in cal && cal.diagnostic_answers !== undefined && !Array.isArray(cal.diagnostic_answers)) {
    return { ok: false, error: 'Trường "calibration.diagnostic_answers" bị hỏng định dạng (cần là mảng).' };
  }

  const merged = safeMergeDeep(defaultState() as unknown as Record<string, unknown>, raw) as unknown as MindState;
  const migratedFrom: '1.0' | undefined = version === '1.0' ? '1.0' : undefined;
  merged.meta.version = '2.0';

  // Clamp numeric settings to safe ranges
  if (typeof merged.settings.font_scale !== 'number' || !Number.isFinite(merged.settings.font_scale)) {
    merged.settings.font_scale = 1;
  } else {
    merged.settings.font_scale = Math.min(1.3, Math.max(0.9, merged.settings.font_scale));
  }
  if (typeof merged.environment_and_bio.continuous_study_min !== 'number' || !Number.isFinite(merged.environment_and_bio.continuous_study_min) || merged.environment_and_bio.continuous_study_min < 0) {
    merged.environment_and_bio.continuous_study_min = 0;
  }

  // Backward-compatible auto-population of selected_subjects from legacy track
  if ((!Array.isArray(merged.profile.selected_subjects) || merged.profile.selected_subjects.length === 0) && merged.profile.track) {
    merged.profile.selected_subjects = defaultSubjectsForTrack(merged.profile.track);
  }
  if (!merged.settings.grounding_mode) {
    merged.settings.grounding_mode = 'combined';
  }
  if (typeof merged.settings.include_mindos_kb !== 'boolean') {
    merged.settings.include_mindos_kb = true;
  }

  return { ok: true, state: merged, migratedFrom };
}
