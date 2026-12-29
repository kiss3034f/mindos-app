import { describe, expect, it } from 'vitest';
import { defaultState } from '../state/schema';
import { createCard } from './srs';
import { computeNextPriorityAction, computeUserLevelProgress } from './progression';
import { addDaysISO, todayISO } from './time';

describe('computeUserLevelProgress', () => {
  it('defaults a fresh user to Level 1 with 0% progress', () => {
    const st = defaultState();
    const res = computeUserLevelProgress(st);
    expect(res.level).toBe(1);
    expect(res.title).toBe('Cấp 1: Vào guồng');
    expect(res.nextLevel).toBe(2);
    expect(res.progressPct).toBe(0);
    expect(res.stats.streakDays).toBe(0);
    expect(res.stats.recallAndPracticeCount).toBe(0);
  });

  it('computes partial progress toward Level 2 correctly', () => {
    const st = defaultState();
    const today = todayISO();
    st.data_collections.seinfeld_streak_dates = [0, -1, -2].map((d) => addDaysISO(today, d)); // 3/5 = 0.6
    st.data_collections.practice_history = [
      { id: 'p1', question_id: 'Q1', correct: true, unsure: false, at: new Date().toISOString() },
    ]; // 1/3 ≈ 0.333
    const res = computeUserLevelProgress(st);
    expect(res.level).toBe(1);
    expect(res.progressPct).toBe(47); // round(((0.6 + 1/3) / 2) * 100)
  });

  it('unlocks Level 2 at 5 streak days and 3 recall/practice completions', () => {
    const st = defaultState();
    const today = todayISO();
    st.data_collections.seinfeld_streak_dates = [0, -1, -2, -3, -4].map((d) => addDaysISO(today, d));
    st.data_collections.spaced_repetition_queue = [
      { ...createCard({ front: 'A', back: 'B', source: 'recall' }), stage: 1 },
      { ...createCard({ front: 'C', back: 'D', source: 'variant' }), stage: 0 },
    ];
    st.data_collections.error_log_20_80 = [
      {
        id: 'e1', key: 'k1', text: 'x', topic: 'T', track: 'THPT_TLH',
        root_cause: 'foundation', origin: 'manual', unsure: false, note: '',
        occurrences: 1, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), resolved: true,
      },
    ];
    const res = computeUserLevelProgress(st);
    expect(res.level).toBe(2);
    expect(res.title).toBe('Cấp 2: Học sâu & Thực chiến');
    expect(res.nextLevel).toBe(3);
  });

  it('unlocks Level 3 at 14 streak days, 10 completions, and 2 holdout runs', () => {
    const st = defaultState();
    const today = todayISO();
    st.data_collections.seinfeld_streak_dates = Array.from({ length: 14 }, (_, i) => addDaysISO(today, -i));
    st.data_collections.practice_history = Array.from({ length: 10 }, (_, i) => ({
      id: `p${i}`, question_id: `Q${i}`, correct: true, unsure: false, at: new Date().toISOString(),
    }));
    st.data_collections.holdout_test_history = [
      { id: 'h1', track: 'THPT_TLH', taken_at: new Date().toISOString(), answers: [], level1_pct: 100, level2_pct: 50, level3_pct: 50, score10: 6.7 },
      { id: 'h2', track: 'THPT_TLH', taken_at: new Date().toISOString(), answers: [], level1_pct: 100, level2_pct: 100, level3_pct: 50, score10: 8.3 },
    ];
    const res = computeUserLevelProgress(st);
    expect(res.level).toBe(3);
    expect(res.title).toBe('Cấp 3: Tối ưu Đột phá');
    expect(res.nextLevel).toBeNull();
    expect(res.progressPct).toBe(100);
  });
});

describe('computeNextPriorityAction', () => {
  it('prioritizes overdue SRS cards first', () => {
    const st = defaultState();
    const past = new Date(Date.now() - 86400_000 * 2);
    st.data_collections.spaced_repetition_queue = [
      { ...createCard({ front: 'Q', back: 'A', source: 'manual' }, past), due_at: past.toISOString() },
    ];
    const act = computeNextPriorityAction(st);
    expect(act.id).toBe('review_srs');
    expect(act.target.space).toBe('study');
    expect(act.target.studySubTab).toBe('memory');
  });

  it('prioritizes repeated unresolved errors over first focus block when no SRS due', () => {
    const st = defaultState();
    st.data_collections.error_log_20_80 = [
      {
        id: 'e1', key: 'log', text: 'Quên đổi chiều', topic: 'Logarit', track: 'THPT_TLH',
        root_cause: 'misread', origin: 'practice', unsure: false, note: '',
        occurrences: 3, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), resolved: false,
      },
    ];
    const act = computeNextPriorityAction(st);
    expect(act.id).toBe('fix_top_error');
    expect(act.title).toContain('Logarit');
    expect(act.target.studySubTab).toBe('practice');
  });

  it('recommends first Parkinson 20m focus block for a fresh user today', () => {
    const st = defaultState();
    const act = computeNextPriorityAction(st);
    expect(act.id).toBe('first_parkinson');
    expect(act.target.studySubTab).toBe('focus');
    expect(act.target.focusPreset).toBe('parkinson20');
    expect(act.target.distractionFree).toBe(true);
  });
});
