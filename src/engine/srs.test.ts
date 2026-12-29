import { describe, it, expect } from 'vitest';
import { createCard, reviewCard, dueCards, formatDueLocal, REVIEW_OFFSETS_DAYS } from './srs';
import { normalizeKey, upsertByKey } from './validate';

const T0 = new Date('2026-12-29T08:00:00');
const days = (n: number) => new Date(T0.getTime() + n * 86400000);

describe('Ebbinghaus spaced repetition (24h → 3d → 7d → 30d)', () => {
  it('uses the four hard checkpoints', () => {
    expect(REVIEW_OFFSETS_DAYS).toEqual([1, 3, 7, 30]);
  });
  it('schedules first review 24 h after creation', () => {
    const c = createCard({ front: 'Định lí Vi-ét', back: 'x1+x2=-b/a', source: 'manual' }, T0);
    expect(c.stage).toBe(0);
    expect(new Date(c.due_at!).getTime() - T0.getTime()).toBe(86400000);
  });
  it('advances along checkpoints measured from the learning anchor', () => {
    let c = createCard({ front: 'a', back: 'b', source: 'manual' }, T0);
    c = reviewCard(c, true, days(1));
    expect(c.stage).toBe(1);
    expect(c.due_at).toBe(days(3).toISOString());
    c = reviewCard(c, true, days(3));
    expect(c.due_at).toBe(days(7).toISOString());
    c = reviewCard(c, true, days(7));
    expect(c.due_at).toBe(days(30).toISOString());
    c = reviewCard(c, true, days(30));
    expect(c.status).toBe('mastered');
    expect(c.due_at).toBeNull();
  });
  it('resets to 24 h from now when forgotten', () => {
    let c = createCard({ front: 'a', back: 'b', source: 'manual' }, T0);
    c = reviewCard(c, true, days(1));
    c = reviewCard(c, false, days(3));
    expect(c.stage).toBe(0);
    expect(c.anchor_at).toBe(days(3).toISOString());
    expect(c.due_at).toBe(days(4).toISOString());
  });
  it('never schedules in the past after a late review', () => {
    let c = createCard({ front: 'a', back: 'b', source: 'manual' }, T0);
    c = reviewCard(c, true, days(5)); // checkpoint 3d already passed
    expect(new Date(c.due_at!).getTime()).toBeGreaterThan(days(5).getTime());
  });
  it('lists only due, unmastered cards oldest-first', () => {
    const a = createCard({ front: 'a', back: '1', source: 'manual' }, T0);
    const b = createCard({ front: 'b', back: '2', source: 'manual' }, days(-2));
    expect(dueCards([a, b], days(0.5)).map((c) => c.front)).toEqual(['b']);
    expect(dueCards([a, b], days(2)).map((c) => c.front)).toEqual(['b', 'a']);
  });
  it('preserves local wall-clock hour on calendar checkpoints (+3d/+7d/+30d) and formats due label', () => {
    const anchor = new Date(2026, 2, 7, 8, 30, 0); // March 7, 08:30 local
    let c = createCard({ front: 'dst', back: 'ok', source: 'manual' }, anchor);
    c = reviewCard(c, true, new Date(2026, 2, 8, 8, 30, 0));
    const due3 = new Date(c.due_at!);
    expect(due3.getHours()).toBe(8);
    expect(due3.getMinutes()).toBe(30);
    expect(formatDueLocal(c.due_at)).toContain('/');
    expect(formatDueLocal(null)).toBe('Hoàn tất');
  });
});

describe('Data cleaning — duplicates', () => {
  it('normalizes case, whitespace and trailing punctuation', () => {
    expect(normalizeKey('  Định  lí Vi-ét. ')).toBe(normalizeKey('định lí vi-ét'));
    expect(normalizeKey('Hóa')).not.toBe(normalizeKey('Hoa'));
  });
  it('upserts by key instead of inserting duplicates', () => {
    const list = [{ key: 'x', occurrences: 1 }];
    const r1 = upsertByKey(list, { key: 'x', occurrences: 1 }, (o) => ({ ...o, occurrences: o.occurrences + 1 }));
    expect(r1.list).toHaveLength(1);
    expect(r1.duplicate).toBe(true);
    expect(r1.list[0].occurrences).toBe(2);
    const r2 = upsertByKey(list, { key: 'y', occurrences: 1 });
    expect(r2.list).toHaveLength(2);
    expect(r2.duplicate).toBe(false);
  });
});
