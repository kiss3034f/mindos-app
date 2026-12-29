// Diagnostic scoring + Calibration Gap (self-report − actual, both on a 10-point scale).
import type { BloomLevel, Track } from '../data/types';
import { round1, clamp } from './time';

export const GAP_THRESHOLD = 1.5;

export function selfScoreMax(track: Track): number {
  return track === 'IELTS' ? 9 : 10;
}

export function normalizeSelfScore(track: Track, score: number): number {
  return round1(clamp((score / selfScoreMax(track)) * 10, 0, 10));
}

export interface DiagItem {
  bloom_level: BloomLevel;
  correct: boolean;
}

export interface DiagScore {
  level1_pct: number;
  level2_pct: number;
  level3_pct: number;
  actual10: number;
  correct: number;
  total: number;
}

export function scoreDiagnostic(items: DiagItem[]): DiagScore {
  const pct = (lvl: BloomLevel) => {
    const xs = items.filter((i) => i.bloom_level === lvl);
    return xs.length ? Math.round((xs.filter((i) => i.correct).length / xs.length) * 100) : 0;
  };
  const correct = items.filter((i) => i.correct).length;
  return {
    level1_pct: pct(1),
    level2_pct: pct(2),
    level3_pct: pct(3),
    actual10: items.length ? round1((correct / items.length) * 10) : 0,
    correct,
    total: items.length,
  };
}

export function calibrationGap(self10: number, actual10: number): number {
  return round1(self10 - actual10);
}

export type GapClass = 'DUNNING_KRUGER' | 'ANCHOR_LOW' | 'CALIBRATED';

export function classifyGap(gap: number): GapClass {
  if (gap >= GAP_THRESHOLD) return 'DUNNING_KRUGER';
  if (gap <= -GAP_THRESHOLD) return 'ANCHOR_LOW';
  return 'CALIBRATED';
}
