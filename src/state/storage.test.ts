import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from './schema';
import { getLastBackupAt, recordLastBackupAt, shouldShowBackupNudge } from './storage';

function createMemStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => { map.delete(k); },
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('storage backup nudge', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemStorage() });
  });

  it('does not nudge when user has low activity', () => {
    const st = defaultState(new Date('2026-01-01T00:00:00Z'));
    expect(
      shouldShowBackupNudge({
        state: st,
        customSourceCount: 0,
        lastBackupAt: null,
        now: new Date('2026-01-20T00:00:00Z'),
      }),
    ).toBe(false);
  });

  it('nudges when active data exists and >= 7 days elapsed since last backup', () => {
    const st = defaultState(new Date('2026-01-01T00:00:00Z'));
    st.data_collections.seinfeld_streak_dates = ['2026-01-02', '2026-01-03', '2026-01-04'];
    expect(
      shouldShowBackupNudge({
        state: st,
        customSourceCount: 0,
        lastBackupAt: null,
        now: new Date('2026-01-09T00:00:00Z'),
      }),
    ).toBe(true);

    // Custom source also counts as active data
    const st2 = defaultState(new Date('2026-01-01T00:00:00Z'));
    expect(
      shouldShowBackupNudge({
        state: st2,
        customSourceCount: 1,
        lastBackupAt: '2026-01-02T00:00:00Z',
        now: new Date('2026-01-10T00:00:00Z'),
      }),
    ).toBe(true);
  });

  it('suppresses nudge for 7 days after recordLastBackupAt()', () => {
    const now = new Date('2026-01-10T00:00:00Z');
    const st = defaultState(new Date('2026-01-01T00:00:00Z'));
    st.data_collections.seinfeld_streak_dates = ['2026-01-02', '2026-01-03', '2026-01-04'];
    const recorded = recordLastBackupAt(now.toISOString());
    expect(getLastBackupAt()).toBe(recorded);
    expect(
      shouldShowBackupNudge({
        state: st,
        customSourceCount: 1,
        lastBackupAt: getLastBackupAt(),
        now: new Date('2026-01-13T00:00:00Z'),
      }),
    ).toBe(false);
  });
});
