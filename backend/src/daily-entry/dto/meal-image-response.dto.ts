/**
 * POST /projects/:projectId/entries/:date/meals/:slot/image 응답.
 * docs/api/02-daily-entry.md §5 — `{ imagePath }` 그대로.
 *
 * 이 경로 문자열은 이후 PUT upsert 본문 `meals[].imagePath` 로 다시 보내져
 * Meal 레코드와 연결된다. 업로드 자체는 Meal/DailyEntry row 를 만들지 않는다.
 */
export interface MealImageResponseDto {
  imagePath: string;
}
