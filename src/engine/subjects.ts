// Deterministic Vietnamese Multi-Subject & Custom Skill Parser, Presets, and Bank Mapping.
import type { Question, Track } from '../data/types';

export interface SubjectPreset {
  id: string;
  label: string;
  track: Track;
  subjects: string[];
}

export const SUBJECT_PRESETS: SubjectPreset[] = [
  {
    id: 'a00',
    label: 'Tổ hợp A00 (Toán, Vật lí, Hóa học)',
    track: 'THPT_TLH',
    subjects: ['Toán', 'Vật lí', 'Hóa học'],
  },
  {
    id: 'a01',
    label: 'Tổ hợp A01 (Toán, Vật lí, Tiếng Anh)',
    track: 'THPT_TLH',
    subjects: ['Toán', 'Vật lí', 'Tiếng Anh'],
  },
  {
    id: 'd01',
    label: 'Tổ hợp D01 (Toán, Ngữ văn, Tiếng Anh)',
    track: 'THPT_TLH',
    subjects: ['Toán', 'Ngữ văn', 'Tiếng Anh'],
  },
  {
    id: 'ielts4',
    label: 'IELTS (4 kỹ năng)',
    track: 'IELTS',
    subjects: ['IELTS Reading', 'IELTS Listening', 'IELTS Writing', 'IELTS Speaking'],
  },
  {
    id: 'vact',
    label: 'ĐGNL V-ACT',
    track: 'THPT_TLH',
    subjects: ['ĐGNL V-ACT', 'Toán', 'Tiếng Anh', 'Tư duy phản biện'],
  },
  {
    id: 'coding',
    label: 'Tự học Lập trình',
    track: 'SKILL',
    subjects: ['Lập trình', 'Python', 'Tư duy phản biện', 'Học cách học'],
  },
];

export const INDIVIDUAL_SUBJECT_CHIPS: string[] = [
  'Toán',
  'Vật lí',
  'Hóa học',
  'Tiếng Anh',
  'Sinh học',
  'Ngữ văn',
  'Lịch sử',
  'Địa lí',
  'IELTS Reading',
  'IELTS Listening',
  'IELTS Writing',
  'IELTS Speaking',
  'ĐGNL V-ACT',
  'Lập trình',
  'Python',
  'Tư duy phản biện',
  'Học cách học',
];

function foldVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Multi-word phrases checked BEFORE single-word tokens (longest first).
const PHRASE_RULES: readonly [string, string][] = [
  ['ielts reading', 'IELTS Reading'],
  ['ielts listening', 'IELTS Listening'],
  ['ielts writing', 'IELTS Writing'],
  ['ielts speaking', 'IELTS Speaking'],
  ['tu duy phan bien', 'Tư duy phản biện'],
  ['hoc cach hoc', 'Học cách học'],
  ['dgnl v-act', 'ĐGNL V-ACT'],
  ['dgnl vact', 'ĐGNL V-ACT'],
  ['vat ly', 'Vật lí'],
  ['vat li', 'Vật lí'],
  ['hoa hoc', 'Hóa học'],
  ['tieng anh', 'Tiếng Anh'],
  ['ngu van', 'Ngữ văn'],
  ['sinh hoc', 'Sinh học'],
  ['lich su', 'Lịch sử'],
  ['dia ly', 'Địa lí'],
  ['dia li', 'Địa lí'],
  ['toan hoc', 'Toán'],
  ['lap trinh', 'Lập trình'],
  ['v-act', 'ĐGNL V-ACT'],
  ['dgnl', 'ĐGNL V-ACT'],
];

const SINGLE_TOKEN_MAP: Record<string, string> = {
  toan: 'Toán',
  math: 'Toán',
  maths: 'Toán',
  ly: 'Vật lí',
  li: 'Vật lí',
  phys: 'Vật lí',
  physics: 'Vật lí',
  hoa: 'Hóa học',
  chem: 'Hóa học',
  chemistry: 'Hóa học',
  anh: 'Tiếng Anh',
  english: 'Tiếng Anh',
  eng: 'Tiếng Anh',
  van: 'Ngữ văn',
  sinh: 'Sinh học',
  bio: 'Sinh học',
  biology: 'Sinh học',
  su: 'Lịch sử',
  dia: 'Địa lí',
  python: 'Python',
  py: 'Python',
  javascript: 'JavaScript',
  js: 'JavaScript',
  typescript: 'TypeScript',
  ts: 'TypeScript',
  coding: 'Lập trình',
  code: 'Lập trình',
  programming: 'Lập trình',
  reading: 'IELTS Reading',
  writing: 'IELTS Writing',
  listening: 'IELTS Listening',
  speaking: 'IELTS Speaking',
  ielts: 'IELTS',
  vact: 'ĐGNL V-ACT',
};

function pushUnique(list: string[], value: string): void {
  const clean = value.trim();
  if (!clean) return;
  const key = foldVi(clean);
  if (!list.some((x) => foldVi(x) === key)) {
    list.push(clean);
  }
}

/**
 * Splits multi-token Vietnamese or English subject/skill input into distinct normalized chips.
 * Examples:
 *  - "toán lý hóa" -> ["Toán", "Vật lí", "Hóa học"]
 *  - "toan, li, anh" -> ["Toán", "Vật lí", "Tiếng Anh"]
 *  - "IELTS Writing, Python" -> ["IELTS Writing", "Python"]
 *  - "Kinh tế vi mô" -> ["Kinh tế vi mô"]
 */
export function parseSubjectInput(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];

  // Split by explicit delimiters + Vietnamese "và"
  const segments = cleaned
    .split(/[,;+/|&\n]+|\s+và\s+|\s+va\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];

  for (const segment of segments) {
    let workingFolded = ` ${foldVi(segment)} `;
    const matchedInSegment: { pos: number; label: string }[] = [];

    // 1. Extract known multi-word phrases greedily
    for (const [phrase, canonical] of PHRASE_RULES) {
      const token = ` ${phrase} `;
      let idx = workingFolded.indexOf(token);
      while (idx !== -1) {
        matchedInSegment.push({ pos: idx, label: canonical });
        workingFolded =
          workingFolded.slice(0, idx) +
          ' ' +
          ' '.repeat(phrase.length) +
          ' ' +
          workingFolded.slice(idx + token.length);
        idx = workingFolded.indexOf(token);
      }
    }

    // 2. Scan remaining single-word tokens
    const remaining = workingFolded.trim().split(/\s+/).filter(Boolean);
    const consumedSingleMatches: string[] = [];
    for (const tok of remaining) {
      const normTok = tok.replace(/^[()[\]{}"'.,;:!?]+|[()[\]{}"'.,;:!?]+$/g, '');
      const mapped = SINGLE_TOKEN_MAP[normTok];
      if (mapped) {
        const pos = foldVi(segment).indexOf(normTok);
        matchedInSegment.push({ pos: pos >= 0 ? pos : 9999, label: mapped });
        consumedSingleMatches.push(normTok);
      }
    }

    if (matchedInSegment.length > 0) {
      matchedInSegment.sort((a, b) => a.pos - b.pos);
      for (const m of matchedInSegment) {
        pushUnique(out, m.label);
      }
      // If user typed something like "toan, Kinh te vi mo" it's already split into segments;
      // if user typed "toan ly hoa", all words matched.
      if (remaining.length > consumedSingleMatches.length) {
        const leftoverWords = segment
          .split(/\s+/)
          .filter((w) => {
            const fw = foldVi(w).replace(/^[()[\]{}"'.,;:!?]+|[()[\]{}"'.,;:!?]+$/g, '');
            if (!fw) return false;
            if (SINGLE_TOKEN_MAP[fw]) return false;
            // skip words belonging to matched phrases
            return !matchedInSegment.some((m) => foldVi(m.label).split(/\s+/).includes(fw));
          });
        const leftover = leftoverWords.join(' ').trim();
        // Only add meaningful multi-char leftover custom terms (avoid stray filler like "va", "mon")
        if (leftover.length >= 2 && !['mon', 'hoc', 'ky', 'nang', 'tu', 'va', 'va'].includes(foldVi(leftover))) {
          pushUnique(out, leftover);
        }
      }
    } else {
      // Pure custom skill/subject name — keep user casing & accents cleanly
      pushUnique(out, segment);
    }
  }

  return out;
}

export function defaultSubjectsForTrack(track: Track | ''): string[] {
  if (track === 'IELTS') return ['IELTS Reading', 'IELTS Listening', 'IELTS Writing', 'IELTS Speaking'];
  if (track === 'SKILL') return ['Lập trình', 'Tư duy phản biện', 'Học cách học'];
  return ['Toán', 'Vật lí', 'Hóa học'];
}

export function inferTrackFromSubjects(subjects: string[], fallback: Track = 'THPT_TLH'): Track {
  if (subjects.length === 0) return fallback;
  let thpt = 0;
  let ielts = 0;
  let skill = 0;

  for (const s of subjects) {
    const f = foldVi(s);
    if (f.includes('ielts') || ['reading', 'writing', 'listening', 'speaking'].includes(f)) {
      ielts += 2;
    } else if (f.includes('lap trinh') || f.includes('python') || f.includes('javascript') || f.includes('typescript') || f.includes('hoc cach hoc')) {
      skill += 2;
    } else if (f.includes('tu duy phan bien')) {
      skill += 1;
    } else if (['toan', 'vat li', 'hoa hoc', 'ngu van', 'sinh hoc', 'tieng anh', 'lich su', 'dia li', 'dgnl v-act'].some((k) => f.includes(k))) {
      thpt += 1;
    }
  }

  if (ielts > thpt && ielts >= skill) return 'IELTS';
  if (skill > thpt && skill > ielts) return 'SKILL';
  if (thpt > 0) return 'THPT_TLH';
  return fallback;
}

export function mapSubjectToBankSubject(subject: string): string | null {
  const f = foldVi(subject);
  if (f === 'toan') return 'Toán';
  if (f === 'vat li' || f === 'vat ly') return 'Vật lí';
  if (f === 'hoa hoc') return 'Hóa học';
  if (f === 'ielts reading' || f === 'reading') return 'Reading';
  if (f === 'ielts listening' || f === 'listening') return 'Listening';
  if (f === 'ielts writing' || f === 'writing') return 'Writing';
  if (f === 'ielts speaking' || f === 'speaking') return 'Speaking';
  if (f === 'lap trinh' || f === 'python' || f === 'javascript' || f === 'typescript') return 'Lập trình';
  if (f === 'tu duy phan bien') return 'Tư duy phản biện';
  if (f === 'hoc cach hoc') return 'Học cách học';
  if (f === 'ielts') return '__ALL_IELTS__';
  return null;
}

export function questionMatchesSubject(q: Question, subject: string): boolean {
  const mapped = mapSubjectToBankSubject(subject);
  if (!mapped) return false;
  if (mapped === '__ALL_IELTS__') return q.track === 'IELTS';
  return foldVi(q.subject) === foldVi(mapped);
}

export function normalizeSubjectKey(subject: string): string {
  return foldVi(subject);
}
