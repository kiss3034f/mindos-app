// Opportunity-cost calculator: converts wasted hours into future income and finite life-weeks.
export const WORK_HOURS_PER_MONTH = 176; // 22 days × 8 h
export const WEEKS_PER_YEAR = 52.1775;
export const WAKING_HOURS_PER_DAY = 16;

export interface OpportunityInput {
  hoursWastedPerDay: number;
  targetMonthlyIncome: number; // VND
  age: number;
  lifeExpectancy: number;
}

export type OpportunityResult =
  | {
      ok: true;
      hourlyValue: number;
      dailyCost: number;
      yearlyCost: number;
      hoursPerYear: number;
      weeksLeft: number;
      wakingWeeksLostLifetime: number;
      wakingSharePct: number;
    }
  | { ok: false; error: string };

export function opportunityCost(i: OpportunityInput): OpportunityResult {
  if (!(i.hoursWastedPerDay > 0 && i.hoursWastedPerDay <= WAKING_HOURS_PER_DAY)) return { ok: false, error: 'Số giờ lãng phí/ngày phải trong khoảng 0–16.' };
  if (!(i.targetMonthlyIncome >= 0)) return { ok: false, error: 'Thu nhập mục tiêu không hợp lệ.' };
  if (!(i.age >= 10 && i.age < i.lifeExpectancy && i.lifeExpectancy <= 110)) return { ok: false, error: 'Tuổi phải nhỏ hơn tuổi thọ dự kiến (≤ 110).' };
  const hourlyValue = Math.round(i.targetMonthlyIncome / WORK_HOURS_PER_MONTH);
  const dailyCost = Math.round(hourlyValue * i.hoursWastedPerDay);
  const yearsLeft = i.lifeExpectancy - i.age;
  return {
    ok: true,
    hourlyValue,
    dailyCost,
    yearlyCost: dailyCost * 365,
    hoursPerYear: Math.round(i.hoursWastedPerDay * 365 * 10) / 10,
    weeksLeft: Math.round(yearsLeft * WEEKS_PER_YEAR),
    wakingWeeksLostLifetime: Math.round(((i.hoursWastedPerDay * 365 * yearsLeft) / (WAKING_HOURS_PER_DAY * 7)) * 10) / 10,
    wakingSharePct: Math.round((i.hoursWastedPerDay / WAKING_HOURS_PER_DAY) * 1000) / 10,
  };
}
