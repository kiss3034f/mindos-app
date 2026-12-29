import { describe, it, expect } from 'vitest';
import { bedtimesForWake, wakeTimesForBed, siestaPlan, sleepDuration, circadianShiftPlan, SLEEP_LATENCY_MIN, CYCLE_MIN } from './sleep';
import { durationMin, formatHM, parseHM, addDaysISO, daysBetweenISO } from './time';

describe('time helpers', () => {
  it('wraps durations across midnight', () => {
    expect(durationMin('23:30', '06:00')).toBe(390);
    expect(durationMin('06:00', '07:30')).toBe(90);
    expect(formatHM(-15)).toBe('23:45');
    expect(parseHM('00:00')).toBe(0);
  });
  it('rejects malformed times', () => {
    expect(() => parseHM('25:00')).toThrow();
    expect(() => parseHM('7:5')).toThrow();
  });
  it('adds days and counts days between dates', () => {
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetweenISO('2026-12-29', '2027-01-28')).toBe(30);
  });
});

describe('90-minute sleep cycle calculator', () => {
  it('uses 90-minute cycles and 15-minute sleep latency', () => {
    expect(CYCLE_MIN).toBe(90);
    expect(SLEEP_LATENCY_MIN).toBe(15);
  });
  it('computes bedtimes for a 06:00 wake-up (5 cycles = 7.5h → lie down 22:15)', () => {
    const opts = bedtimesForWake('06:00');
    const five = opts.find((o) => o.cycles === 5)!;
    expect(five.bedtime).toBe('22:15');
    expect(five.sleepHours).toBe(7.5);
    expect(five.recommended).toBe(true);
    const four = opts.find((o) => o.cycles === 4)!;
    expect(four.bedtime).toBe('23:45');
    expect(four.sleepHours).toBe(6);
    expect(four.requiresSiesta).toBe(true);
    expect(opts.find((o) => o.cycles === 6)!.bedtime).toBe('20:45');
  });
  it('computes wake times for a 23:00 bedtime', () => {
    const opts = wakeTimesForBed('23:00');
    expect(opts.find((o) => o.cycles === 5)!.wake).toBe('06:45');
    expect(opts.find((o) => o.cycles === 4)!.wake).toBe('05:15');
    expect(opts.find((o) => o.cycles === 6)!.wake).toBe('08:15');
  });
  it('measures habitual sleep and cycle alignment', () => {
    const d = sleepDuration('22:15', '06:00');
    expect(d.hours).toBe(7.75);
    expect(d.cycles).toBe(5); // (465 - 15) / 90 = 5
    expect(d.alignedToCycleEnd).toBe(true);
    const off = sleepDuration('23:00', '06:00');
    expect(off.alignedToCycleEnd).toBe(false);
  });
});

describe('Siesta planner', () => {
  it('defaults to 26 minutes and stays inside 12:00–14:00', () => {
    const s = siestaPlan('12:30');
    expect(s.minutes).toBe(26);
    expect(s.end).toBe('12:56');
    expect(s.warnings).toHaveLength(0);
  });
  it('warns when longer than 45 minutes or outside the window', () => {
    expect(siestaPlan('12:00', 60).warnings.join(' ')).toMatch(/45/);
    expect(siestaPlan('15:30', 20).warnings.join(' ')).toMatch(/12:00/);
    expect(siestaPlan('13:50', 26).warnings.join(' ')).toMatch(/14:00/);
  });
});

describe('5-day circadian shift', () => {
  it('fixes the early wake time first and moves bedtime in 90-minute multiples', () => {
    const plan = circadianShiftPlan({ currentBed: '01:00', targetWake: '06:00' });
    expect(plan).toHaveLength(5);
    expect(plan.every((d) => d.wake === '06:00')).toBe(true);
    expect(plan.map((d) => d.cycles)).toEqual([4, 4, 4, 5, 5]);
    expect(plan[0].bed).toBe('23:45');
    expect(plan[4].bed).toBe('22:15');
    plan.forEach((d) => expect((durationMin(d.bed, d.wake) - 15) % 90).toBe(0));
  });
});
