// Time helpers — all times are "HH:MM" strings on a 24h clock; arithmetic wraps at midnight.

export const MIN_PER_DAY = 1440;

export function isValidHM(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function parseHM(s: string): number {
  if (!isValidHM(s)) throw new Error(`Giờ không hợp lệ: "${s}" (định dạng HH:MM)`);
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function formatHM(totalMinutes: number): string {
  const t = mod(Math.round(totalMinutes), MIN_PER_DAY);
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Minutes from start to end, wrapping past midnight (23:30 → 06:00 = 390). Equal times = 0. */
export function durationMin(start: string, end: string): number {
  return mod(parseHM(end) - parseHM(start), MIN_PER_DAY);
}

export function addMinutes(hm: string, minutes: number): string {
  return formatHM(parseHM(hm) + minutes);
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return todayISO(dt);
}

export function daysBetweenISO(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
