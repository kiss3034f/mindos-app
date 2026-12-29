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
  const anchor = new Date(card.anchor_at).getTime();
  let due = anchor + REVIEW_OFFSETS_DAYS[stage] * DAY_MS;
  if (due <= now.getTime()) {
    // Late review: keep the gap between checkpoints instead of scheduling in the past.
    due = now.getTime() + (REVIEW_OFFSETS_DAYS[stage] - REVIEW_OFFSETS_DAYS[stage - 1]) * DAY_MS;
  }
  return { ...card, history, stage, due_at: new Date(due).toISOString() };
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
