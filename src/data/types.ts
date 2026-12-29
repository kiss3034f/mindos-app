// Shared content contracts for MindOS question banks and knowledge catalogs.
// Pure types only (erasable syntax) so data files can be checked with `node --experimental-strip-types`.

export type Track = 'THPT_TLH' | 'IELTS' | 'SKILL';
export type BloomLevel = 1 | 2 | 3;
export type QuestionType = 'concept_mcq' | 'find_error' | 'parse_problem' | 'short_explain';
export type DatasetSplit = 'practice' | 'holdout_test';

export interface Question {
  /** Unique id, format `<TRACK>-L<level>-<nn>`, e.g. "THPT-L1-01", "IELTS-L3-07", "SKILL-L2-10". */
  id: string;
  track: Track;
  /** Subject / skill area, e.g. "Toán", "Vật lí", "Hóa học", "Reading", "Writing", "Lập trình". */
  subject: string;
  /** Short topic name, e.g. "Hàm số bậc hai". */
  topic: string;
  bloom_level: BloomLevel;
  type: QuestionType;
  /** Full problem statement. Plain text; formulas in Unicode (x², √, π, ≤, Δ, →, H₂O). */
  stem: string;
  /** Exactly 4 options. */
  options: [string, string, string, string];
  /** Index (0..3) of the single correct option. */
  answer_index: 0 | 1 | 2 | 3;
  /** Hint tier 1: lock the givens / name the trap. MUST NOT reveal the answer. */
  trap_hint: string;
  /** 2–3 Socratic back-questions asked before unlocking (tier 2). Must not reveal the answer. */
  socratic_questions: string[];
  /** Full worked explanation, shown only after the learner commits an answer (tier 3). */
  explanation: string;
  /** Chavruta reverse question shown with the explanation ("What if…?", "Why not…?"). */
  reverse_question: string;
  /** Verifiable source, e.g. "SGK Toán 10 (KNTT), Chương III – Hàm số bậc hai". */
  source_reference: string;
  dataset_split: DatasetSplit;
}

export const BLOOM_LABEL: Record<BloomLevel, string> = {
  1: 'Cấp 1 · Nền tảng (Nhớ & Hiểu)',
  2: 'Cấp 2 · Thực chiến (Vận dụng & Phân tích)',
  3: 'Cấp 3 · Đột phá (Đánh giá & Sáng tạo)',
};

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  concept_mcq: 'Trắc nghiệm bản chất',
  find_error: 'Tìm lỗi sai logic',
  parse_problem: 'Bóc tách đề',
  short_explain: 'Giải thích ngắn',
};
