// Ebbinghaus hard-checkpoint scheduler: reviews at 24h, 3d, 7d, 30d after the learning anchor.
import { uid } from './time';
import { normalizeKey } from './validate';

export const REVIEW_OFFSETS_DAYS = [1, 3, 7, 30] as const;
const DAY_MS = 86400000;

export type CardSource = 'error' | 'variant' | 'recall' | 'mnemonic' | 'note' | 'manual';

export interface SrsCard {
  id: string;
  key: string;
  front: string;
  back: string;
  source: CardSource;
  created_at: string;
  anchor_at: string; // learning (or relearning) moment; checkpoints are measured from here
  stage: number; // number of checkpoints passed (0..4)
  due_at: string | null;
  status: 'learning' | 'mastered';
  history: { at: string; recalled: boolean }[];
}

export function createCard(input: { front: string; back: string; source: CardSource }, now: Date = new Date()): SrsCard {
  const iso = now.toISOString();
  return {
    id: uid('card'),
    key: normalizeKey(input.front),
    front: input.front.trim(),
    back: input.back.trim(),
    source: input.source,
    created_at: iso,
    anchor_at: iso,
    stage: 0,
    due_at: new Date(now.getTime() + REVIEW_OFFSETS_DAYS[0] * DAY_MS).toISOString(),
    status: 'learning',
    history: [],
  };
}

function addCalendarDaysSafe(anchor: Date, offsetDays: number): Date {
  // Checkpoint 1 (24h) uses exact +24h; multi-day checkpoints preserve local wall-clock hour across DST.
  if (offsetDays === 1) return new Date(anchor.getTime() + DAY_MS);
  return new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    anchor.getDate() + offsetDays,
    anchor.getHours(),
    anchor.getMinutes(),
    anchor.getSeconds(),
    anchor.getMilliseconds(),
  );
}

export function reviewCard(card: SrsCard, recalled: boolean, now: Date = new Date()): SrsCard {
  const history = [...card.history, { at: now.toISOString(), recalled }];
  if (!recalled) {
    return {
      ...card,
      history,
      stage: 0,
      status: 'learning',
      anchor_at: now.toISOString(),
      due_at: new Date(now.getTime() + REVIEW_OFFSETS_DAYS[0] * DAY_MS).toISOString(),
    };
  }
  const stage = card.stage + 1;
  if (stage >= REVIEW_OFFSETS_DAYS.length) return { ...card, history, stage, status: 'mastered', due_at: null };
  const anchor = new Date(card.anchor_at);
  let dueDate = addCalendarDaysSafe(anchor, REVIEW_OFFSETS_DAYS[stage]);
  if (dueDate.getTime() <= now.getTime()) {
    // Late review: keep the gap between checkpoints instead of scheduling in the past.
    const gap = REVIEW_OFFSETS_DAYS[stage] - REVIEW_OFFSETS_DAYS[stage - 1];
    dueDate = addCalendarDaysSafe(now, gap);
  }
  return { ...card, history, stage, due_at: dueDate.toISOString() };
}

export function formatDueLocal(dueAt: string | null): string {
  if (!dueAt) return 'Hoàn tất';
  const d = new Date(dueAt);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function dueCards(cards: SrsCard[], now: Date = new Date()): SrsCard[] {
  return cards
    .filter((c) => c.status !== 'mastered' && c.due_at !== null && new Date(c.due_at).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime());
}

export function nextCheckpointLabel(card: SrsCard): string {
  if (card.status === 'mastered') return 'Đã thuộc (qua đủ 4 mốc)';
  const labels = ['24 giờ', '3 ngày', '7 ngày', '30 ngày'];
  return `Mốc ${card.stage + 1}/4 · ${labels[card.stage]}`;
}
