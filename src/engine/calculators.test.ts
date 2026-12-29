import { describe, it, expect } from 'vitest';
import { galpin } from './water';
import { opportunityCost } from './opportunity';
import { normalizeSelfScore, scoreDiagnostic, calibrationGap, classifyGap } from './calibration';
import { filterLoad } from './filter';

describe('Galpin water calculator', () => {
  it('needs 2 × W ml every 20 minutes of deep study', () => {
    const r = galpin(60);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.mlPer20Min).toBe(120);
    expect(r.mlPerHourStudy).toBe(360);
    expect(r.dailyTargetMl).toBe(2500); // 60 × 35 = 2100 → clamped into 2.5–3 L band
  });
  it('clamps daily target to 3 L for heavy users', () => {
    const r = galpin(100);
    expect(r.ok && r.dailyTargetMl).toBe(3000);
    const mid = galpin(80);
    expect(mid.ok && mid.dailyTargetMl).toBe(2800);
  });
  it('rejects invalid weights', () => {
    expect(galpin(0).ok).toBe(false);
    expect(galpin(-5).ok).toBe(false);
    expect(galpin(400).ok).toBe(false);
    expect(galpin(Number.NaN).ok).toBe(false);
  });
});

describe('Opportunity cost calculator', () => {
  it('converts wasted hours into future income and finite weeks', () => {
    const r = opportunityCost({ hoursWastedPerDay: 2, targetMonthlyIncome: 17_600_000, age: 17, lifeExpectancy: 75 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.hourlyValue).toBe(100_000); // 17.6M / 176 h
    expect(r.dailyCost).toBe(200_000);
    expect(r.yearlyCost).toBe(73_000_000);
    expect(r.hoursPerYear).toBe(730);
    expect(r.weeksLeft).toBe(3026); // round(58 × 52.1775)
    expect(r.wakingWeeksLostLifetime).toBeCloseTo((2 * 365 * 58) / 112, 1);
    expect(r.wakingSharePct).toBe(12.5); // 2 / 16 waking hours
  });
  it('rejects nonsense inputs', () => {
    expect(opportunityCost({ hoursWastedPerDay: 30, targetMonthlyIncome: 1, age: 17, lifeExpectancy: 75 }).ok).toBe(false);
    expect(opportunityCost({ hoursWastedPerDay: 1, targetMonthlyIncome: 1, age: 80, lifeExpectancy: 75 }).ok).toBe(false);
  });
});

describe('Calibration gap', () => {
  it('normalizes self scores to a 10-point scale', () => {
    expect(normalizeSelfScore('THPT_TLH', 7)).toBe(7);
    expect(normalizeSelfScore('IELTS', 6.3)).toBe(7);
    expect(normalizeSelfScore('IELTS', 9)).toBe(10);
    expect(normalizeSelfScore('SKILL', 4)).toBe(4);
  });
  it('scores the 6-item diagnostic by Bloom level', () => {
    const r = scoreDiagnostic([
      { bloom_level: 1, correct: true },
      { bloom_level: 1, correct: false },
      { bloom_level: 2, correct: true },
      { bloom_level: 2, correct: true },
      { bloom_level: 3, correct: false },
      { bloom_level: 3, correct: false },
    ]);
    expect(r.level1_pct).toBe(50);
    expect(r.level2_pct).toBe(100);
    expect(r.level3_pct).toBe(0);
    expect(r.actual10).toBe(5);
  });
  it('computes gap = self − actual and classifies with ±1.5 thresholds', () => {
    expect(calibrationGap(8, 5)).toBe(3);
    expect(classifyGap(1.5)).toBe('DUNNING_KRUGER');
    expect(classifyGap(1.4)).toBe('CALIBRATED');
    expect(classifyGap(-1.5)).toBe('ANCHOR_LOW');
    expect(calibrationGap(3.3, 6.7)).toBe(-3.4);
  });
});

describe('Water-filter cognitive load', () => {
  it('fills with continuous minutes and overflows at 90 min without break', () => {
    expect(filterLoad(30, 30).state).toBe('clear');
    expect(filterLoad(60, 60).state).toBe('filling');
    expect(filterLoad(90, 90).state).toBe('overflow');
    expect(filterLoad(10, 370).state).toBe('overflow'); // > 6h deep work in a day
  });
});
