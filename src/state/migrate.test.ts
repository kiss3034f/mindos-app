import { describe, it, expect } from 'vitest';
import { migrateV1ToV2 } from './migrate';

const sampleV1 = {
  meta: {
    version: '1.0',
    consent_accepted: true,
    age_confirmed_13plus: true,
    guardian_ack_under16: true,
    onboarding_done: true,
    created_at: '2026-12-01T08:00:00.000Z',
    last_updated: '2026-12-10T08:00:00.000Z',
  },
  settings: { font_scale: 1.1, reduce_motion: true, ai_enabled: false, ai_provider: 'gemini', ai_api_key: '' },
  profile: {
    track: 'THPT_TLH',
    grade_or_context: 'Lớp 12 A00',
    subject_combo: '',
    ielts_skill: '',
    self_score: 7,
    target_score: 9,
    prophetic_enabled: false,
    prophetic_goal: '',
    deadline: '2027-06-25',
    big_why: 'Đậu ngành CNTT',
    age_band: '16-17',
  },
  calibration: {
    level1_pct: 50,
    level2_pct: 50,
    level3_pct: 0,
    actual_score10: 3.3,
    self_score10: 7,
    calibration_gap: 3.7,
    detected_biases: ['dunning'],
    diagnostic_answers: [],
    taken_at: '2026-12-01T08:10:00.000Z',
  },
  cognitive_audit: { class_absorption: 3, encoding_active: 2, thinking_style: 'LOGIC', question_reverse_eng: 2 },
  environment_and_bio: {
    fixed_schedule: [{ id: 'f1', start: '07:00', end: '11:30', label: 'Trường' }],
    free_long_slots: [{ id: 'l1', start: '19:30', end: '21:30', label: 'Tối' }],
    free_micro_slots: [],
    study_space_quality: 4,
    has_peer_partner: true,
    weight_kg: 58,
    bed_time: '23:00',
    wake_time: '06:30',
    sleep_hours: 7.5,
    siesta_enabled: false,
    post_meal_fatigue: false,
    exercise_freq: 3,
    water_liters: 2,
    screen_time_hours: 2,
    study_hours_per_day: 3,
    progress_feeling: 3,
    distraction_triggers: ['procrastination'],
  },
  active_playbook: {
    domino_goal: 'Hàm số bậc hai',
    core_strategy: 'foundation_recall',
    execution_techniques: ['holdout_error_checklist'],
    bio_fix: 'bio_maintain',
    daily_input_kpi: 'KPI ngày',
    weekly_output_kpi: 'KPI tuần',
    zanshin_ritual: ['Dọn bàn'],
    loss_aversion_pledge: '2 phiên mỗi ngày',
    pledge_partner: 'Minh',
    pledge_penalty: '50k',
    why_recommended: [],
    alerts: [],
    weights: { foundation_recall: 15 },
    generated_at: '2026-12-01T08:10:00.000Z',
    cycle_start: '2026-12-01',
    sabbath_day: 0,
    sprint_days: [1, 2, 3],
  },
  data_collections: {
    error_log_20_80: [
      {
        id: 'e1',
        key: 'ham so',
        text: 'Sai dấu Δ',
        topic: 'Hàm số',
        track: 'THPT_TLH',
        root_cause: 'reasoning',
        origin: 'diagnostic',
        unsure: false,
        note: 'Kiểm tra dấu',
        occurrences: 2,
        created_at: '2026-12-01T08:15:00.000Z',
        last_seen_at: '2026-12-05T08:15:00.000Z',
        resolved: false,
      },
    ],
    spaced_repetition_queue: [],
    two_column_notes: [
      {
        id: 'n1',
        title: 'Ghi chú V1',
        left: 'Ý chính',
        right: 'Ví dụ',
        created_at: '2026-12-02T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
    ],
    mnemonics_cards: [],
    sticky_monkey_inbox: [],
    seinfeld_streak_dates: ['2026-12-27', '2026-12-28'],
    holdout_test_history: [],
    content_reports: [],
    practice_history: [],
    focus_sessions: [],
    weekly_reviews: [],
    kumon_goals: [],
    checklists: {},
    bias_scan: { present: 4 },
    screen_time_log: [],
    skill_debt: [],
    pareto_wizard: { p1: '1000 từ' },
    jewish_lab: {},
    visualization_log: [],
  },
};

describe('migrateV1ToV2 & JSON sanitization', () => {
  it('migrates V1.0 profile to V2.0 preserving errors, notes, streaks, and filling V2 defaults', () => {
    const res = migrateV1ToV2(sampleV1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.migratedFrom).toBe('1.0');
    expect(res.state.meta.version).toBe('2.0');
    expect(res.state.profile.big_why).toBe('Đậu ngành CNTT');
    expect(res.state.active_playbook.domino_goal).toBe('Hàm số bậc hai');
    expect(res.state.data_collections.error_log_20_80).toHaveLength(1);
    expect(res.state.data_collections.error_log_20_80[0].occurrences).toBe(2);
    expect(res.state.data_collections.two_column_notes[0].title).toBe('Ghi chú V1');
    expect(res.state.data_collections.seinfeld_streak_dates).toEqual(['2026-12-27', '2026-12-28']);
    // V2 defaults populated cleanly
    expect(res.state.environment_and_bio.continuous_study_min).toBe(0);
    expect(res.state.environment_and_bio.last_break_at).toBe('');
    expect(res.state.data_collections.detox_journal).toEqual([]);
    expect(res.state.data_collections.visualization_gain).toBe('');
    expect(res.state.data_collections.visualization_loss).toBe('');
  });

  it('rejects unknown schema versions and non-object inputs', () => {
    expect(migrateV1ToV2(null).ok).toBe(false);
    expect(migrateV1ToV2([]).ok).toBe(false);
    expect(migrateV1ToV2({ meta: { version: '9.9' }, profile: {}, calibration: {}, data_collections: {} }).ok).toBe(false);
  });

  it('rejects malformed nested array fields instead of crashing later', () => {
    const bad = structuredClone(sampleV1) as Record<string, unknown>;
    (bad.data_collections as Record<string, unknown>).error_log_20_80 = 'corrupt';
    const res = migrateV1ToV2(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/error_log_20_80/);

    const badEnv = structuredClone(sampleV1) as Record<string, unknown>;
    (badEnv.environment_and_bio as Record<string, unknown>).fixed_schedule = { nope: true };
    expect(migrateV1ToV2(badEnv).ok).toBe(false);
  });

  it('strips dangerous prototype pollution keys (__proto__, constructor, prototype)', () => {
    const raw = JSON.parse(
      JSON.stringify(sampleV1).replace('"meta":', '"__proto__":{"polluted":true},"constructor":{"bad":1},"meta":'),
    );
    const res = migrateV1ToV2(raw);
    expect(res.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('accepts already-V2.0 profiles without marking migratedFrom', () => {
    const v1Res = migrateV1ToV2(sampleV1);
    expect(v1Res.ok).toBe(true);
    if (!v1Res.ok) return;
    v1Res.state.data_collections.visualization_gain = 'Tự chủ học tập';
    const v2Res = migrateV1ToV2(v1Res.state);
    expect(v2Res.ok).toBe(true);
    if (!v2Res.ok) return;
    expect(v2Res.migratedFrom).toBeUndefined();
    expect(v2Res.state.meta.version).toBe('2.0');
    expect(v2Res.state.data_collections.visualization_gain).toBe('Tự chủ học tập');
  });
});
