// 02-project 달력 마커 — entries.ts의 VALID_ENTRIES(콘텐츠 보유 entry만)에서 해당 월 추출.
// 진실의 출처는 entries.ts의 hasAnyEntryContent — 달력 마커·리스트·단건 패널이 같은 기준을 본다.

import type { CalendarResponse } from "@/lib/types/project";
import { getValidEntries } from "./entries";

// month: "YYYY-MM" → 해당 월의 daysWithRecords
export function getMockCalendar(month: string): CalendarResponse {
  const days = getValidEntries()
    .filter((e) => e.date.startsWith(`${month}-`))
    .map((e) => e.date);
  return { month, daysWithRecords: days };
}
