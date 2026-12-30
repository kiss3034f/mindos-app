// Canonical MindOS state (mirrors the JSON schema in the spec; extra fields are additive).
import type { BloomLevel, Track } from '../data/types';
import type { SrsCard } from '../engine/srs';
import type { Slot } from '../engine/validate';

export type TrapId = 'procrastination' | 'distraction' | 'cow' | 'fear_compare' | 'no_retention';
export type ThinkingStyle = 'LOGIC' | 'VISUAL' | 'ROTE';
export type RootCause = 'foundation' | 'misread' | 'reasoning' | 'bias' | 'unclassified';
export type GroundingMode = 'strict_user_only' | 'combined' | 'open_verify';

export const ROOT_CAUSE_LABEL: Record<RootCause, string> = {
  foundation: 'Hổng nền tảng',
  misread: 'Đọc sót đề',
  reasoning: 'Lỗi suy luận',
  bias: 'Bẫy tâm lý',
  unclassified: 'Chưa phân loại',
};

export const TRAP_LABEL: Record<TrapId, string> = {
  procrastination: 'Trì hoãn',
  distraction: 'Mất tập trung',
  cow: 'Làm việc râu ria "Con Bò"',
  fear_compare: 'Sợ sai / So sánh',
  no_retention: 'Học nhiều không vào',
};

export interface DiagAnswer {
  question_id: string;
  bloom_level: BloomLevel;
  chosen: number;
  correct: boolean;
  unsure: boolean;
}

export interface WhyItem {
  target: string; // method id or alert id
  reasons: string[];
}

export interface ErrorEntry {
  id: string;
  key: string;
  question_id?: string;
  text: string;
  subject?: string;
  topic: string;
  track: Track | '';
  bloom_level?: BloomLevel;
  root_cause: RootCause;
  origin: 'diagnostic' | 'practice' | 'holdout' | 'manual' | 'pretest';
  unsure: boolean;
  note: string;
  occurrences: number;
  created_at: string;
  last_seen_at: string;
  srs_card_id?: string;
  resolved: boolean;
}

export interface TwoColumnNote {
  id: string;
  title: string;
  left: string;
  right: string;
  created_at: string;
  updated_at: string;
}

export interface MnemonicCard {
  id: string;
  key: string;
  concept: string;
  meaning: string;
  image: string;
  bizarre_scene: string;
  created_at: string;
}

export interface Sticky {
  id: string;
  text: string;
  done: boolean;
  created_at: string;
}

export interface HoldoutRun {
  id: string;
  track: Track;
  taken_at: string;
  answers: DiagAnswer[];
  level1_pct: number;
  level2_pct: number;
  level3_pct: number;
  score10: number;
}

export interface ContentReport {
  id: string;
  question_id: string;
  kind: 'answer_wrong' | 'unclear' | 'source' | 'typo' | 'other';
  note: string;
  created_at: string;
}

export interface PracticeAttempt {
  id: string;
  question_id: string;
  correct: boolean;
  unsure: boolean;
  at: string;
}

export interface FocusSession {
  id: string;
  mode: 'parkinson20' | 'p30_5' | 'block50_10' | 'block90_20' | 'kaizen6';
  task: string;
  minutes: number;
  started_at: string;
  completed: boolean;
}

export interface WeeklyReview {
  id: string;
  at: string;
  root_cause_counts: Record<RootCause, number>;
  streak_days_last7: number;
  weight_changes: Record<string, number>;
  summary: string[];
}

export interface KumonGoal {
  id: string;
  title: string;
  steps: { id: string; text: string; done: boolean; done_at?: string }[];
  last_review_date?: string; // date the learner did the 2-min review of yesterday's step
  created_at: string;
}

export interface DetoxEntry {
  id: string;
  bias_id: string;
  kind: '5whys' | 'reframe' | 'sunk_cost' | 'note';
  answers: string[];
  created_at: string;
}

export interface CustomSourceItem {
  id: string;
  title: string;
  subject: string;
  kind: 'note' | 'problem' | 'summary';
  content: string;
  created_at: string;
}

export interface MockExamRun {
  id: string;
  taken_at: string;
  subjects: string[];
  question_count: number;
  duration_min: number;
  elapsed_sec: number;
  predicted_score10: number;
  actual_score10: number;
  calibration_gap: number;
  correct_count: number;
  wrong_question_ids: string[];
}

export interface CustomSourceMeta {
  id: string;
  title: string;
  subjectTag: string;
  kind: 'note' | 'problem' | 'summary' | 'file';
  sourceFormat?: 'pdf' | 'docx' | 'image' | 'text';
  wordCount: number;
  chunkCount: number;
  enabled: boolean;
  createdAt: string;
}

export interface MindState {
  meta: {
    version: '2.0';
    consent_accepted: boolean;
    age_confirmed_13plus: boolean;
    guardian_ack_under16: boolean;
    onboarding_done: boolean;
    created_at: string;
    last_updated: string;
  };
  settings: {
    font_scale: number; // 0.9 – 1.3
    reduce_motion: boolean;
    ai_enabled: boolean;
    ai_provider: 'gemini' | 'openai';
    ai_api_key: string;
    preview_all_levels?: boolean;
    quick_start_dismissed?: boolean;
    grounding_mode?: GroundingMode;
    include_mindos_kb?: boolean;
  };
  profile: {
    track: Track | '';
    grade_or_context: string;
    subject_combo: string;
    ielts_skill: string;
    selected_subjects?: string[];
    self_score: number;
    target_score: number;
    prophetic_enabled: boolean;
    prophetic_goal: string;
    deadline: string;
    big_why: string;
    age_band: '13-15' | '16-17' | '18+' | '';
  };
  calibration: {
    level1_pct: number;
    level2_pct: number;
    level3_pct: number;
    actual_score10: number;
    self_score10: number;
    calibration_gap: number;
    detected_biases: string[];
    diagnostic_answers: DiagAnswer[];
    taken_at: string;
  };
  cognitive_audit: {
    class_absorption: number;
    encoding_active: number;
    thinking_style: ThinkingStyle;
    question_reverse_eng: number;
  };
  environment_and_bio: {
    fixed_schedule: Slot[];
    free_long_slots: Slot[];
    free_micro_slots: Slot[];
    study_space_quality: number;
    has_peer_partner: boolean;
    weight_kg: number;
    bed_time: string;
    wake_time: string;
    sleep_hours: number;
    siesta_enabled: boolean;
    post_meal_fatigue: boolean;
    exercise_freq: number; // sessions per week
    water_liters: number;
    screen_time_hours: number;
    study_hours_per_day: number;
    progress_feeling: number; // 1 (đứng yên) … 5 (tiến bộ rõ)
    distraction_triggers: TrapId[];
    continuous_study_min: number;
    last_break_at: string;
  };
  active_playbook: {
    domino_goal: string;
    core_strategy: string;
    execution_techniques: string[];
    bio_fix: string;
    daily_input_kpi: string;
    weekly_output_kpi: string;
    zanshin_ritual: string[];
    loss_aversion_pledge: string;
    pledge_partner: string;
    pledge_penalty: string;
    why_recommended: WhyItem[];
    alerts: string[];
    weights: Record<string, number>;
    generated_at: string;
    cycle_start: string;
    sabbath_day: number | null; // 0 = CN … 6 = T7
    sprint_days: number[];
  };
  data_collections: {
    error_log_20_80: ErrorEntry[];
    spaced_repetition_queue: SrsCard[];
    two_column_notes: TwoColumnNote[];
    mnemonics_cards: MnemonicCard[];
    sticky_monkey_inbox: Sticky[];
    seinfeld_streak_dates: string[];
    holdout_test_history: HoldoutRun[];
    mock_exam_history?: MockExamRun[];
    content_reports: ContentReport[];
    practice_history: PracticeAttempt[];
    focus_sessions: FocusSession[];
    weekly_reviews: WeeklyReview[];
    kumon_goals: KumonGoal[];
    checklists: Record<string, Record<string, boolean>>; // checklistId → itemId → checked (per day where relevant)
    bias_scan: Record<string, number>; // biasId → 1..5
    screen_time_log: { date: string; hours: number }[];
    skill_debt: { id: string; skill: string; direction: 'compound' | 'debt'; minutes_per_day: number; created_at: string }[];
    pareto_wizard: Record<string, string>;
    jewish_lab: Record<string, string>;
    visualization_log: string[];
    visualization_gain: string;
    visualization_loss: string;
    detox_journal: DetoxEntry[];
    custom_sources?: CustomSourceItem[];
    custom_source_meta?: CustomSourceMeta[];
  };
}

export function defaultState(now: Date = new Date()): MindState {
  const iso = now.toISOString();
  return {
    meta: { version: '2.0', consent_accepted: false, age_confirmed_13plus: false, guardian_ack_under16: false, onboarding_done: false, created_at: iso, last_updated: iso },
    settings: { font_scale: 1, reduce_motion: false, ai_enabled: false, ai_provider: 'gemini', ai_api_key: '', preview_all_levels: false, quick_start_dismissed: false, grounding_mode: 'combined', include_mindos_kb: true },
    profile: {
      track: '', grade_or_context: '', subject_combo: '', ielts_skill: '', selected_subjects: [], self_score: 0, target_score: 0,
      prophetic_enabled: false, prophetic_goal: '', deadline: '', big_why: '', age_band: '',
    },
    calibration: { level1_pct: 0, level2_pct: 0, level3_pct: 0, actual_score10: 0, self_score10: 0, calibration_gap: 0, detected_biases: [], diagnostic_answers: [], taken_at: '' },
    cognitive_audit: { class_absorption: 3, encoding_active: 3, thinking_style: 'LOGIC', question_reverse_eng: 3 },
    environment_and_bio: {
      fixed_schedule: [], free_long_slots: [], free_micro_slots: [], study_space_quality: 3, has_peer_partner: false,
      weight_kg: 0, bed_time: '23:00', wake_time: '06:30', sleep_hours: 7.5, siesta_enabled: false, post_meal_fatigue: false,
      exercise_freq: 2, water_liters: 1.5, screen_time_hours: 3, study_hours_per_day: 3, progress_feeling: 3, distraction_triggers: [],
      continuous_study_min: 0, last_break_at: '',
    },
    active_playbook: {
      domino_goal: '', core_strategy: '', execution_techniques: [], bio_fix: '', daily_input_kpi: '', weekly_output_kpi: '',
      zanshin_ritual: ['Dọn sạch mặt bàn, chỉ để tài liệu của phiên này', 'Bật Airplane mode / tắt thông báo', 'Uống một ngụm nước và hít thở sâu 3 lần'],
      loss_aversion_pledge: '', pledge_partner: '', pledge_penalty: '', why_recommended: [], alerts: [], weights: {},
      generated_at: '', cycle_start: '', sabbath_day: null, sprint_days: [],
    },
    data_collections: {
      error_log_20_80: [], spaced_repetition_queue: [], two_column_notes: [], mnemonics_cards: [], sticky_monkey_inbox: [],
      seinfeld_streak_dates: [], holdout_test_history: [], mock_exam_history: [], content_reports: [], practice_history: [], focus_sessions: [],
      weekly_reviews: [], kumon_goals: [], checklists: {}, bias_scan: {}, screen_time_log: [], skill_debt: [],
      pareto_wizard: {}, jewish_lab: {}, visualization_log: [],
      visualization_gain: '', visualization_loss: '', detox_journal: [], custom_sources: [], custom_source_meta: [],
    },
  };
}
