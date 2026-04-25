/**
 * GET /projects/:projectId/calendar 응답 모양.
 * docs/api/04-browse.md §1 "성공 응답" 과 글자 단위 일치.
 *
 * - `month`: 요청한 월 (에코), `YYYY-MM`
 * - `daysWithRecords`: 해당 월에 DailyEntry(soft delete 제외)가 있는 날짜의 `YYYY-MM-DD` 배열, 오름차순
 */
export interface CalendarResponseDto {
  month: string;
  daysWithRecords: string[];
}
