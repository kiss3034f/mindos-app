import { describe, expect, it } from 'vitest';
import { parseSubjectInput, inferTrackFromSubjects } from './subjects';
import { getDiagnosticSet, getPracticePoolForSubjects } from '../data/questions';
import { migrateV1ToV2 } from '../state/migrate';
import { defaultState } from '../state/schema';

describe('parseSubjectInput', () => {
  it('maps "toán lý hóa" to 3 separate canonical Vietnamese subjects', () => {
    expect(parseSubjectInput('toán lý hóa')).toEqual(['Toán', 'Vật lí', 'Hóa học']);
  });

  it('maps unaccented comma-separated synonyms "toan, li, anh"', () => {
    expect(parseSubjectInput('toan, li, anh')).toEqual(['Toán', 'Vật lí', 'Tiếng Anh']);
  });

  it('maps mixed English/Vietnamese skills "IELTS Writing, Python"', () => {
    expect(parseSubjectInput('IELTS Writing, Python')).toEqual(['IELTS Writing', 'Python']);
  });

  it('preserves unknown custom skill names and deduplicates', () => {
    expect(parseSubjectInput('Kinh tế vi mô, UI Design, toán, toan')).toEqual([
      'Kinh tế vi mô',
      'UI Design',
      'Toán',
    ]);
  });

  it('infers appropriate track from selected subjects', () => {
    expect(inferTrackFromSubjects(['IELTS Reading', 'IELTS Writing'])).toBe('IELTS');
    expect(inferTrackFromSubjects(['Python', 'Lập trình'])).toBe('SKILL');
    expect(inferTrackFromSubjects(['Toán', 'Vật lí', 'Hóa học'])).toBe('THPT_TLH');
  });
});

describe('multi-subject diagnostic & migration', () => {
  it('auto-populates selected_subjects during V1 -> V2 migration', () => {
    const base = defaultState();
    const legacy = {
      ...base,
      meta: { ...base.meta, version: '1.0' },
      profile: { ...base.profile, track: 'THPT_TLH', selected_subjects: [] },
    };
    const res = migrateV1ToV2(legacy);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.profile.selected_subjects).toEqual(['Toán', 'Vật lí', 'Hóa học']);
    }
  });

  it('distributes diagnostic 6 questions across ALL selected subjects with Bloom 1-3 balance', () => {
    const qs = getDiagnosticSet('THPT_TLH', ['Toán', 'Vật lí', 'Hóa học']);
    expect(qs).toHaveLength(6);
    expect(qs.filter((q) => q.bloom_level === 1)).toHaveLength(2);
    expect(qs.filter((q) => q.bloom_level === 2)).toHaveLength(2);
    expect(qs.filter((q) => q.bloom_level === 3)).toHaveLength(2);
    const subjects = new Set(qs.map((q) => q.subject));
    expect(subjects.has('Toán')).toBe(true);
    expect(subjects.has('Vật lí')).toBe(true);
    expect(subjects.has('Hóa học')).toBe(true);
  });

  it('returns empty diagnostic for custom-only skills without prebuilt questions', () => {
    expect(getDiagnosticSet('SKILL', ['Kinh tế vi mô', 'UI Design'])).toEqual([]);
  });

  it('builds practice pool combining matched subjects across tracks', () => {
    const pool = getPracticePoolForSubjects('THPT_TLH', ['Toán', 'IELTS Writing']);
    const subjects = new Set(pool.map((q) => q.subject));
    expect(subjects.has('Toán')).toBe(true);
    expect(subjects.has('Writing')).toBe(true);
  });
});
