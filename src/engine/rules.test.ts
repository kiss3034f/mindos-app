import { describe, it, expect } from 'vitest';
import { buildPlaybook } from './rules';
import { defaultState, type MindState } from '../state/schema';
import { buildTimeBlocks } from './schedule';

function makeState(mutate: (s: MindState) => void): MindState {
  const s = defaultState();
  s.profile.track = 'THPT_TLH';
  s.calibration.level1_pct = 80;
  s.calibration.level2_pct = 80;
  s.calibration.level3_pct = 80;
  s.calibration.self_score10 = 8;
  s.calibration.actual_score10 = 8;
  s.calibration.calibration_gap = 0;
  s.environment_and_bio.sleep_hours = 7.5;
  s.environment_and_bio.exercise_freq = 3;
  s.environment_and_bio.water_liters = 2.5;
  s.environment_and_bio.screen_time_hours = 1;
  s.environment_and_bio.study_hours_per_day = 2;
  s.environment_and_bio.progress_feeling = 4;
  mutate(s);
  return s;
}

describe('Playbook If-Then Rule Engine', () => {
  it('enforces Lean System Cap (1 core strategy, <=2 execution techniques, 1 bio-fix)', () => {
    const s = makeState((st) => {
      st.calibration.level1_pct = 40;
      st.calibration.calibration_gap = 3;
      st.environment_and_bio.screen_time_hours = 5;
      st.environment_and_bio.distraction_triggers = ['procrastination', 'cow', 'no_retention'];
      st.cognitive_audit.thinking_style = 'ROTE';
      st.environment_and_bio.free_micro_slots = [{ id: 'm1', start: '07:00', end: '07:20', label: 'Xe buýt' }];
    });
    const pb = buildPlaybook(s);
    expect(pb.core_strategy).toBe('foundation_recall');
    expect(pb.execution_techniques.length).toBeLessThanOrEqual(2);
    expect(pb.bio_fix).toBeTruthy();
    expect(pb.why_recommended.length).toBeGreaterThan(0);
  });

  it('assigns foundation_recall when Level 1 < 60% or encoding_active <= 2', () => {
    const a = buildPlaybook(makeState((s) => { s.calibration.level1_pct = 50; }));
    expect(a.core_strategy).toBe('foundation_recall');
    const b = buildPlaybook(makeState((s) => { s.cognitive_audit.encoding_active = 2; }));
    expect(b.core_strategy).toBe('foundation_recall');
  });

  it('assigns application_lab when Level 1 >= 70% but Level 2-3 < 60% or reverse_eng <= 2', () => {
    const a = buildPlaybook(makeState((s) => { s.calibration.level1_pct = 100; s.calibration.level2_pct = 50; }));
    expect(a.core_strategy).toBe('application_lab');
    const b = buildPlaybook(makeState((s) => { s.cognitive_audit.question_reverse_eng = 2; }));
    expect(b.core_strategy).toBe('application_lab');
  });

  it('triggers Dunning-Kruger alert when calibration_gap >= +1.5', () => {
    const pb = buildPlaybook(makeState((s) => { s.calibration.calibration_gap = 2.0; }));
    expect(pb.alerts.join(' ')).toMatch(/Dunning-Kruger/);
    expect(pb.execution_techniques).toContain('holdout_error_checklist');
  });

  it('triggers low-anchor alert when calibration_gap <= -1.5', () => {
    const pb = buildPlaybook(makeState((s) => { s.calibration.calibration_gap = -2.0; }));
    expect(pb.alerts.join(' ')).toMatch(/Mỏ neo tự ti/);
    expect(pb.execution_techniques).toContain('kumon_smallwins_reframe');
  });

  it('triggers anti_procrastination for high screen time or procrastination trap', () => {
    const pb = buildPlaybook(makeState((s) => { s.environment_and_bio.screen_time_hours = 4; }));
    expect(pb.execution_techniques).toContain('anti_procrastination');
  });

  it('triggers pareto_domino for >=4h/day low progress or cow trap', () => {
    const pb = buildPlaybook(makeState((s) => {
      s.environment_and_bio.study_hours_per_day = 5;
      s.environment_and_bio.progress_feeling = 2;
    }));
    expect(pb.core_strategy).toBe('pareto_domino');
  });

  it('triggers bio_reset for poor sleep, post-meal fatigue, or low exercise', () => {
    const pb = buildPlaybook(makeState((s) => { s.environment_and_bio.post_meal_fatigue = true; }));
    expect(pb.bio_fix).toBe('bio_reset');
  });

  it('triggers dual_notes_mnemonics for rote style and kaizen6 when free time < 60m', () => {
    const pb = buildPlaybook(makeState((s) => {
      s.cognitive_audit.thinking_style = 'ROTE';
      s.environment_and_bio.free_micro_slots = [{ id: '1', start: '12:00', end: '12:25', label: 'Trưa' }];
    }));
    expect(pb.execution_techniques).toContain('kaizen6');
    expect(pb.execution_techniques).toContain('dual_notes_mnemonics');
  });

  it('closes the 60–69% L1 dead zone by routing to application_lab when L2 or L3 < 60%', () => {
    const pb = buildPlaybook(makeState((s) => {
      s.calibration.level1_pct = 65;
      s.calibration.level2_pct = 40;
      s.calibration.level3_pct = 80;
    }));
    expect(pb.core_strategy).toBe('application_lab');
  });

  it('honors weekly review weights for both core_strategy and execution_techniques', () => {
    const pb = buildPlaybook(makeState((s) => {
      s.calibration.level1_pct = 75;
      s.calibration.level2_pct = 75;
      s.calibration.level3_pct = 75;
      s.active_playbook.weights = { foundation_recall: 15, kaizen6: 20 };
    }));
    expect(pb.core_strategy).toBe('foundation_recall');
    expect(pb.execution_techniques).toContain('kaizen6');
    expect(pb.why_recommended.some((w) => w.target === 'foundation_recall' && w.reasons.join(' ').includes('7 ngày'))).toBe(true);
    expect(pb.why_recommended.some((w) => w.target === 'kaizen6' && w.reasons.join(' ').includes('7 ngày'))).toBe(true);
  });

  it('breaks equal-priority ties deterministically and keeps Lean Cap <= 2', () => {
    const pb = buildPlaybook(makeState((s) => {
      s.calibration.calibration_gap = 2.0; // 100
      s.active_playbook.weights = { holdout_error_checklist: 0, anti_procrastination: 10, kaizen6: 15 };
      s.environment_and_bio.screen_time_hours = 4; // 90 + 10 = 100
      s.environment_and_bio.free_micro_slots = [{ id: 'm1', start: '12:00', end: '12:20', label: 'Trưa' }]; // 85 + 15 = 100
    }));
    expect(pb.execution_techniques).toEqual(['holdout_error_checklist', 'anti_procrastination']);
  });
});

describe('Time Blocking scheduler', () => {
  it('sorts fixed, golden-hour deep blocks, and micro slots chronologically', () => {
    const s = makeState((st) => {
      st.active_playbook.domino_goal = 'Hàm số bậc hai';
      st.environment_and_bio.fixed_schedule = [{ id: 'f1', start: '07:00', end: '11:30', label: 'Học trên trường' }];
      st.environment_and_bio.free_long_slots = [{ id: 'l1', start: '15:00', end: '17:00', label: 'Chiều' }];
      st.environment_and_bio.free_micro_slots = [{ id: 'm1', start: '06:30', end: '06:50', label: 'Sáng' }];
    });
    const blocks = buildTimeBlocks(s);
    expect(blocks.map((b) => b.kind)).toEqual(['micro', 'fixed', 'deep']);
    expect(blocks[2].goldenHour).toBe(true);
    expect(blocks[2].activity).toContain('Hàm số bậc hai');
    expect(blocks[2].overlapWarning).toBeUndefined();
  });

  it('flags overlap when a deep or micro free slot collides with a fixed schedule block', () => {
    const s = makeState((st) => {
      st.environment_and_bio.fixed_schedule = [{ id: 'f1', start: '07:00', end: '11:30', label: 'Học chính khóa' }];
      st.environment_and_bio.free_long_slots = [{ id: 'l1', start: '10:00', end: '12:00', label: 'Tự học' }];
    });
    const blocks = buildTimeBlocks(s);
    const deep = blocks.find((b) => b.kind === 'deep')!;
    expect(deep.overlapWarning).toMatch(/Học chính khóa/);
  });
});
