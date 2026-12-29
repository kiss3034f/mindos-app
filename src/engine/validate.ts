// Data-cleaning layer (Bước 2): validation + de-duplication helpers.
import type { BloomLevel, Track } from '../data/types';
import { isValidHM } from './time';
import { sleepDuration } from './sleep';

export function normalizeKey(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:!?…]+$/u, '')
    .trim();
}

export function upsertByKey<T extends { key: string }>(
  list: T[],
  item: T,
  onDuplicate?: (existing: T) => T,
): { list: T[]; duplicate: boolean } {
  const idx = list.findIndex((x) => x.key === item.key);
  if (idx === -1) return { list: [...list, item], duplicate: false };
  const next = [...list];
  if (onDuplicate) next[idx] = onDuplicate(list[idx]);
  return { list: next, duplicate: true };
}

export function validateScore(track: Track, value: number): string | null {
  if (!Number.isFinite(value)) return 'Hãy nhập một con số.';
  if (track === 'IELTS') {
    if (value < 0 || value > 9) return 'Band IELTS nằm trong 0–9.';
    if (Math.round(value * 2) !== value * 2) return 'Band IELTS theo bước 0.5 (ví dụ 6.0, 6.5).';
    return null;
  }
  if (value < 0 || value > 10) return 'Điểm nằm trong thang 0–10.';
  return null;
}

export function validateSleep(bed: string, wake: string): { ok: boolean; hours: number; error?: string } {
  if (!isValidHM(bed) || !isValidHM(wake)) return { ok: false, hours: 0, error: 'Giờ cần theo định dạng HH:MM.' };
  const d = sleepDuration(bed, wake);
  if (d.hours < 3) return { ok: false, hours: d.hours, error: 'Khoảng ngủ dưới 3 giờ — kiểm tra lại giờ ngủ/dậy (có thể bạn nhầm SA/CH).' };
  if (d.hours > 14) return { ok: false, hours: d.hours, error: 'Khoảng ngủ trên 14 giờ — kiểm tra lại giờ ngủ/dậy.' };
  return { ok: true, hours: d.hours };
}

export function normalizeBloom(label: string | number): BloomLevel | null {
  const s = String(label).toLowerCase();
  if (/^(1|cấp 1|level 1|nhớ|hiểu|remember|understand)/.test(s)) return 1;
  if (/^(2|cấp 2|level 2|vận dụng|phân tích|apply|analy)/.test(s)) return 2;
  if (/^(3|cấp 3|level 3|đánh giá|sáng tạo|evaluat|creat)/.test(s)) return 3;
  return null;
}

export interface Slot {
  id: string;
  start: string;
  end: string;
  label: string;
}

export function validateSlot(slot: Pick<Slot, 'start' | 'end'>, kind: 'long' | 'micro' | 'fixed'): string | null {
  if (!isValidHM(slot.start) || !isValidHM(slot.end)) return 'Giờ cần theo định dạng HH:MM.';
  const [sh, sm] = slot.start.split(':').map(Number);
  const [eh, em] = slot.end.split(':').map(Number);
  const len = eh * 60 + em - (sh * 60 + sm);
  if (len <= 0) return 'Giờ kết thúc phải sau giờ bắt đầu (trong cùng ngày).';
  if (kind === 'long' && len < 90) return 'Khung rảnh dài cần tối thiểu 90 phút.';
  if (kind === 'micro' && (len < 10 || len > 45)) return 'Khung rảnh vụn nên dài 10–45 phút (lý tưởng 15–30).';
  return null;
}

export function slotMinutes(slot: Pick<Slot, 'start' | 'end'>): number {
  const [sh, sm] = slot.start.split(':').map(Number);
  const [eh, em] = slot.end.split(':').map(Number);
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}
