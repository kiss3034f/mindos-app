// Galpin-style hydration calculator (spec: 2 × W ml every 20 min of deep study; daily ≈ 2.5–3 L).
import { clamp } from './time';

export type GalpinResult =
  | { ok: true; weightKg: number; mlPer20Min: number; mlPerHourStudy: number; dailyTargetMl: number; glassesOf250: number }
  | { ok: false; error: string };

export function galpin(weightKg: number): GalpinResult {
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250) {
    return { ok: false, error: 'Cân nặng cần nằm trong khoảng 25–250 kg.' };
  }
  const mlPer20Min = Math.round(2 * weightKg);
  const dailyTargetMl = Math.round(clamp(weightKg * 35, 2500, 3000) / 50) * 50;
  return {
    ok: true,
    weightKg,
    mlPer20Min,
    mlPerHourStudy: mlPer20Min * 3,
    dailyTargetMl,
    glassesOf250: Math.ceil(dailyTargetMl / 250),
  };
}
