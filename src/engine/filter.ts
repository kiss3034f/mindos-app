// "Water-filter effect": continuous study load. The filter clogs after ~90 min without a break
// or > 6 h of deep work in a day.
export const CONTINUOUS_LIMIT_MIN = 90;
export const DAILY_LIMIT_MIN = 360;

export type FilterState = 'clear' | 'filling' | 'overflow';

export interface FilterLoad {
  pct: number;
  state: FilterState;
  message: string;
}

export function filterLoad(continuousMin: number, todayMin: number): FilterLoad {
  const pct = Math.round(Math.max(continuousMin / CONTINUOUS_LIMIT_MIN, todayMin / DAILY_LIMIT_MIN) * 100);
  if (pct >= 100)
    return { pct: Math.min(pct, 100), state: 'overflow', message: 'Màng lọc đang tràn — hãy dừng lại đi bộ 10 phút hoặc nghỉ tuyệt đối.' };
  if (pct >= 60) return { pct, state: 'filling', message: 'Màng lọc đang đầy dần. Lên kế hoạch nghỉ trong 15–30 phút tới.' };
  return { pct, state: 'clear', message: 'Màng lọc thông thoáng. Tiếp tục single-task.' };
}
