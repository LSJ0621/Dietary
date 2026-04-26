// 한국어 날짜·숫자 포맷 헬퍼

const longKr = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});

const dotKr = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const monthDayKr = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});

/** "2026년 4월 25일 토요일" */
export function formatDateLong(iso: string): string {
  return longKr.format(new Date(`${iso}T00:00:00`));
}

/** "2026.02.01 ~ 2026.04.30" */
export function formatPeriod(start: string, end: string): string {
  return `${dotKr.format(new Date(`${start}T00:00:00`)).replace(/\. /g, ".").replace(/\.$/, "")} ~ ${dotKr.format(new Date(`${end}T00:00:00`)).replace(/\. /g, ".").replace(/\.$/, "")}`;
}

/** "4월 23일" */
export function formatMonthDay(iso: string): string {
  return monthDayKr.format(new Date(`${iso}T00:00:00`));
}

/** "4월 26일 (일)" — 02-project 상세 패널·리스트 카드·다이얼로그 공통 */
export function formatMonthDayWithDow(iso: string): string {
  const [, m, d] = iso.split("-");
  const dow = new Date(`${iso}T00:00:00`).toLocaleDateString("ko-KR", {
    weekday: "short",
  });
  return `${Number(m)}월 ${Number(d)}일 (${dow.replace("요일", "")})`;
}

/** -4.8 → "-4.8 kg", null → "—" */
export function formatWeight(kg: number | null): string {
  if (kg === null || Number.isNaN(kg)) return "—";
  return `${kg.toFixed(1)} kg`;
}

/** -4.8 → "-4.8 kg", 0 → "0.0 kg", null → "—" */
export function formatWeightDelta(kg: number | null): string {
  if (kg === null || Number.isNaN(kg)) return "—";
  const sign = kg > 0 ? "+" : "";
  return `${sign}${kg.toFixed(1)} kg`;
}

/** 47.19 → "47%" (소수 절사, 표시는 정수) */
export function formatPercent(p: number): string {
  return `${Math.round(p)}%`;
}

/**
 * 연속 기록일수 카피. docs/screens/01-home.md §5.A.4.1 — 0/1/N 분기.
 * 0 → "오늘부터 다시 시작", 1 → "오늘 첫 기록", N≥2 → "${N}일째 이어가는 중"
 */
export function formatStreakCaption(streak: number): string {
  if (streak <= 0) return "오늘부터 다시 시작";
  if (streak === 1) return "오늘 첫 기록";
  return `${streak}일째 이어가는 중`;
}

/**
 * 책 CTA 카운트 카피. docs/screens/01-home.md §5.A.6.1 — 0/1/N 분기.
 * 0 → "첫 하루를 기록해 보세요.", N≥1 → "${N}개의 하루가 모였어요."
 */
export function formatRecordedDaysCaption(recordedDays: number): string {
  if (recordedDays <= 0) return "첫 하루를 기록해 보세요.";
  return `${recordedDays}개의 하루가 모였어요.`;
}
