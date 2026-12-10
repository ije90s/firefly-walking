// 날짜 규칙: 빛은 기기 로컬 시간 기준, 산책을 시작한 시각의 날짜로 센다 (PRD §3, D-024).
// 날짜는 "YYYY-MM-DD" 글자로 다룬다. 시간대 계산 없이 같은 날인지 글자 비교로 알 수 있다.

/** 기기 로컬 시간 기준 날짜 글자. 예: 2026-12-10 */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 실제로 있는 날짜의 "YYYY-MM-DD" 글자인지. 2026-13-45, 2026-02-30은 false */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}
