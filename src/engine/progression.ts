// Lightweight 3-Level Progression Engine & Priority Next-Action Resolver for MindOS.
// Pure functions derived strictly from existing MindState collections (zero schema breakage).
import type { MindState } from '../state/schema';
import type { NavTarget } from '../data/methods';
import { dueCards } from './srs';
import { todayISO } from './time';

export type MasteryLevel = 1 | 2 | 3;

export interface LevelRequirement {
  id: string;
  label: string;
  current: number;
  target: number;
  met: boolean;
}

export interface UserLevelProgress {
  level: MasteryLevel;
  title: string;
  subtitle: string;
  nextLevel: MasteryLevel | null;
  nextLevelTitle: string | null;
  progressPct: number;
  summaryText: string;
  requirements: LevelRequirement[];
  stats: {
    streakDays: number;
    recallAndPracticeCount: number;
    resolvedErrorCount: number;
    holdoutCount: number;
  };
}

export const LEVEL_TITLES: Record<MasteryLevel, string> = {
  1: 'Cấp 1: Vào guồng',
  2: 'Cấp 2: Học sâu & Thực chiến',
  3: 'Cấp 3: Tối ưu Đột phá',
};

const LEVEL_SUBTITLES: Record<MasteryLevel, string> = {
  1: 'Xây nhịp học đều đặn mỗi ngày, giảm ma sát khởi động và ôn thẻ cơ bản.',
  2: 'Làm chủ Phòng 4 bước, Sổ Lỗi Sai 20/80 và Time Blocking không xao nhãng.',
  3: 'Tối ưu nén dữ liệu sâu (2 Cột Hẹp, Hình ảnh Kỳ dị) và kiểm chứng Holdout độc lập.',
};

export function computeUserLevelProgress(state: MindState): UserLevelProgress {
  const dc = state.data_collections;
  const streakDays = new Set(dc.seinfeld_streak_dates ?? []).size;
  const reviewedOrRecallCards = (dc.spaced_repetition_queue ?? []).filter(
    (c) => (c.stage ?? 0) > 0 || (c.history?.length ?? 0) > 0 || c.source === 'recall' || c.source === 'variant',
  ).length;
  const resolvedErrorCount = (dc.error_log_20_80 ?? []).filter((e) => e.resolved).length;
  const practiceCount = (dc.practice_history ?? []).length;
  const recallAndPracticeCount = reviewedOrRecallCards + resolvedErrorCount + practiceCount;
  const holdoutCount = (dc.holdout_test_history ?? []).length;

  const stats = {
    streakDays,
    recallAndPracticeCount,
    resolvedErrorCount,
    holdoutCount,
  };

  // Determine unlocked mastery level (default new users -> Level 1)
  let level: MasteryLevel = 1;
  if (streakDays >= 14 && recallAndPracticeCount >= 10 && holdoutCount >= 2) {
    level = 3;
  } else if (streakDays >= 5 && recallAndPracticeCount >= 3) {
    level = 2;
  }

  if (level === 1) {
    const requirements: LevelRequirement[] = [
      {
        id: 'streak',
        label: 'Ngày chuỗi Seinfeld',
        current: streakDays,
        target: 5,
        met: streakDays >= 5,
      },
      {
        id: 'recall_practice',
        label: 'Phiên Active Recall / Luyện đề',
        current: recallAndPracticeCount,
        target: 3,
        met: recallAndPracticeCount >= 3,
      },
    ];
    const ratioSum = requirements.reduce((acc, r) => acc + Math.min(1, r.current / r.target), 0);
    const progressPct = Math.round((ratioSum / requirements.length) * 100);
    return {
      level: 1,
      title: LEVEL_TITLES[1],
      subtitle: LEVEL_SUBTITLES[1],
      nextLevel: 2,
      nextLevelTitle: LEVEL_TITLES[2],
      progressPct,
      summaryText: 'Hoàn thành 5 ngày chuỗi & 3 phiên Active Recall để mở Cấp 2',
      requirements,
      stats,
    };
  }

  if (level === 2) {
    const requirements: LevelRequirement[] = [
      {
        id: 'streak',
        label: 'Ngày chuỗi Seinfeld',
        current: streakDays,
        target: 14,
        met: streakDays >= 14,
      },
      {
        id: 'recall_practice',
        label: 'Phiên Active Recall / Luyện đề',
        current: recallAndPracticeCount,
        target: 10,
        met: recallAndPracticeCount >= 10,
      },
      {
        id: 'holdout',
        label: 'Lần kiểm chứng Holdout 20%',
        current: holdoutCount,
        target: 2,
        met: holdoutCount >= 2,
      },
    ];
    const ratioSum = requirements.reduce((acc, r) => acc + Math.min(1, r.current / r.target), 0);
    const progressPct = Math.round((ratioSum / requirements.length) * 100);
    return {
      level: 2,
      title: LEVEL_TITLES[2],
      subtitle: LEVEL_SUBTITLES[2],
      nextLevel: 3,
      nextLevelTitle: LEVEL_TITLES[3],
      progressPct,
      summaryText: 'Đạt 14 ngày chuỗi, 10 phiên Active Recall & 2 bài Holdout để mở Cấp 3',
      requirements,
      stats,
    };
  }

  return {
    level: 3,
    title: LEVEL_TITLES[3],
    subtitle: LEVEL_SUBTITLES[3],
    nextLevel: null,
    nextLevelTitle: null,
    progressPct: 100,
    summaryText: 'Bạn đã mở khóa đầy đủ cả 3 cấp độ phương pháp MindOS.',
    requirements: [
      { id: 'streak', label: 'Ngày chuỗi Seinfeld', current: streakDays, target: 14, met: true },
      { id: 'recall_practice', label: 'Phiên Active Recall / Luyện đề', current: recallAndPracticeCount, target: 10, met: true },
      { id: 'holdout', label: 'Lần kiểm chứng Holdout 20%', current: holdoutCount, target: 2, met: true },
    ],
    stats,
  };
}

export interface PriorityAction {
  id: string;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  target: NavTarget;
}

export function computeNextPriorityAction(state: MindState, now: Date = new Date()): PriorityAction {
  const due = dueCards(state.data_collections.spaced_repetition_queue ?? [], now);
  if (due.length > 0) {
    return {
      id: 'review_srs',
      badge: 'Ưu tiên số 1 · Chống quên',
      title: `Ôn ngay ${due.length} thẻ Ebbinghaus đang đến hạn`,
      description: 'Dành 3–5 phút tự truy xuất trước khi học bài mới để chặn đường cong quên.',
      ctaLabel: 'Ôn thẻ ngay',
      target: { space: 'study', studySubTab: 'memory', memoryTool: 'srs' },
    };
  }

  const activeErrors = (state.data_collections.error_log_20_80 ?? []).filter((e) => !e.resolved);
  const topRepeated = [...activeErrors].sort((a, b) => b.occurrences - a.occurrences)[0];
  if (topRepeated && topRepeated.occurrences >= 2) {
    return {
      id: 'fix_top_error',
      badge: 'Ưu tiên số 1 · Gỡ nút thắt 20/80',
      title: `Gỡ nút thắt "${topRepeated.topic}" (lặp ${topRepeated.occurrences}×)`,
      description: 'Đi qua 4 bước khóa dữ kiện – Feynman để xử lý tận gốc lỗi sai hay lặp lại nhất.',
      ctaLabel: 'Luyện đề 4 bước ngay',
      target: { space: 'study', studySubTab: 'practice', practiceMode: 'room4' },
    };
  }

  const today = todayISO(now);
  const todayFocusMin = (state.data_collections.focus_sessions ?? [])
    .filter((s) => s.started_at.slice(0, 10) === today)
    .reduce((acc, s) => acc + s.minutes, 0);

  if (todayFocusMin === 0) {
    return {
      id: 'first_parkinson',
      badge: 'Ưu tiên số 1 · Vào guồng hôm nay',
      title: 'Chốt phiên tập trung đầu tiên hôm nay (Parkinson 20p)',
      description: 'Chỉ cần 1 đầu việc siêu cụ thể và 20 phút không xao nhãng để giữ chuỗi Seinfeld.',
      ctaLabel: 'Bắt đầu phiên 20 phút',
      target: { space: 'study', studySubTab: 'focus', focusPreset: 'parkinson20', distractionFree: true, openZanshin: true },
    };
  }

  const holdoutCount = (state.data_collections.holdout_test_history ?? []).length;
  const practiceCount = (state.data_collections.practice_history ?? []).length;
  if (holdoutCount === 0 && practiceCount >= 3) {
    return {
      id: 'run_holdout',
      badge: 'Ưu tiên số 1 · Kiểm chứng thật',
      title: 'Làm bài Kiểm chứng độc lập Holdout 20% đầu tiên',
      description: 'Đo năng lực thật trên 6 câu chưa từng luyện để kiểm tra tiến bộ không ảo giác.',
      ctaLabel: 'Làm bài Holdout 20%',
      target: { space: 'progress', progressSubTab: 'holdout' },
    };
  }

  return {
    id: 'practice_4step',
    badge: 'Ưu tiên tiếp theo · Học sâu',
    title: 'Giải 1–2 câu trong Phòng Đọc đề 4 bước',
    description: 'Khóa dữ kiện, tự suy luận và giải thích lại bằng Feynman trước khi mở đáp án.',
    ctaLabel: 'Mở Phòng luyện đề',
    target: { space: 'study', studySubTab: 'practice', practiceMode: 'room4' },
  };
}
