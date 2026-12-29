// Deterministic 90-minute sleep-cycle engine (Rule Engine layer — no generated content).
import { addMinutes, durationMin, formatHM, parseHM, mod, round1, clamp, MIN_PER_DAY } from './time';

export const CYCLE_MIN = 90;
export const SLEEP_LATENCY_MIN = 15;
export const SIESTA_DEFAULT_MIN = 26;
export const SIESTA_MAX_MIN = 45;
export const SIESTA_WINDOW = { start: '12:00', end: '14:00' } as const;

export interface BedtimeOption {
  cycles: number;
  bedtime: string; // time to lie down (includes 15-min latency)
  sleepHours: number;
  recommended: boolean; // 5 cycles (7.5h) is the default for teens / heavy memorisation phases
  requiresSiesta: boolean; // 4 cycles (6h) only with a controlled siesta
}

export function bedtimesForWake(wake: string, cyclesList: number[] = [6, 5, 4]): BedtimeOption[] {
  return cyclesList.map((cycles) => ({
    cycles,
    bedtime: addMinutes(wake, -(cycles * CYCLE_MIN + SLEEP_LATENCY_MIN)),
    sleepHours: (cycles * CYCLE_MIN) / 60,
    recommended: cycles === 5,
    requiresSiesta: cycles <= 4,
  }));
}

export interface WakeOption {
  cycles: number;
  wake: string;
  sleepHours: number;
  recommended: boolean;
  requiresSiesta: boolean;
}

export function wakeTimesForBed(bed: string, cyclesList: number[] = [4, 5, 6]): WakeOption[] {
  return cyclesList.map((cycles) => ({
    cycles,
    wake: addMinutes(bed, SLEEP_LATENCY_MIN + cycles * CYCLE_MIN),
    sleepHours: (cycles * CYCLE_MIN) / 60,
    recommended: cycles === 5,
    requiresSiesta: cycles <= 4,
  }));
}

export interface SleepDuration {
  minutes: number;
  hours: number;
  cycles: number; // whole cycles after subtracting latency
  alignedToCycleEnd: boolean; // wake within ±10 min of a cycle boundary
}

export function sleepDuration(bed: string, wake: string): SleepDuration {
  const minutes = durationMin(bed, wake);
  const asleep = Math.max(0, minutes - SLEEP_LATENCY_MIN);
  const rem = asleep % CYCLE_MIN;
  return {
    minutes,
    hours: Math.round((minutes / 60) * 100) / 100,
    cycles: Math.round(asleep / CYCLE_MIN),
    alignedToCycleEnd: rem <= 10 || rem >= CYCLE_MIN - 10,
  };
}

export interface SiestaPlan {
  start: string;
  end: string;
  minutes: number;
  warnings: string[];
}

export function siestaPlan(start: string, minutes: number = SIESTA_DEFAULT_MIN): SiestaPlan {
  const warnings: string[] = [];
  const s = parseHM(start);
  const ws = parseHM(SIESTA_WINDOW.start);
  const we = parseHM(SIESTA_WINDOW.end);
  if (minutes > SIESTA_MAX_MIN) warnings.push(`Ngủ trưa quá ${SIESTA_MAX_MIN} phút dễ rơi vào ngủ sâu, dậy sẽ ì ạch (sleep inertia).`);
  if (minutes < 10) warnings.push('Dưới 10 phút thường chưa đủ để não "reset" sự chú ý.');
  if (s < ws || s >= we) warnings.push(`Nên bắt đầu trong khung ${SIESTA_WINDOW.start}–${SIESTA_WINDOW.end} để không ảnh hưởng giấc ngủ đêm.`);
  else if (s + minutes > we) warnings.push(`Giấc trưa kéo quá ${SIESTA_WINDOW.end}; hãy bắt đầu sớm hơn.`);
  return { start, end: formatHM(s + minutes), minutes, warnings };
}

export interface ShiftDay {
  day: number;
  bed: string;
  wake: string;
  cycles: number;
  sleepHours: number;
}

/**
 * 5-day circadian reset: the early wake time is fixed from day 1; bedtime follows,
 * moving linearly from the current habit toward the 5-cycle target and snapped to whole 90-min cycles (min 4).
 */
export function circadianShiftPlan(opts: { currentBed: string; targetWake: string; targetCycles?: number }): ShiftDay[] {
  const targetCycles = opts.targetCycles ?? 5;
  const wake = parseHM(opts.targetWake);
  const targetBed = wake - SLEEP_LATENCY_MIN - targetCycles * CYCLE_MIN; // may be negative (previous day)
  // Express current bedtime on the same timeline as targetBed (within ±12h).
  let cur = parseHM(opts.currentBed);
  while (cur - targetBed > MIN_PER_DAY / 2) cur -= MIN_PER_DAY;
  while (targetBed - cur > MIN_PER_DAY / 2) cur += MIN_PER_DAY;
  const days: ShiftDay[] = [];
  for (let d = 1; d <= 5; d++) {
    const linear = cur + ((targetBed - cur) * d) / 5;
    const available = mod(wake - linear, MIN_PER_DAY) - SLEEP_LATENCY_MIN;
    const cycles = clamp(Math.round(available / CYCLE_MIN), 4, Math.max(4, targetCycles + 1));
    days.push({
      day: d,
      bed: formatHM(wake - SLEEP_LATENCY_MIN - cycles * CYCLE_MIN),
      wake: opts.targetWake,
      cycles,
      sleepHours: round1((cycles * CYCLE_MIN) / 60),
    });
  }
  return days;
}
