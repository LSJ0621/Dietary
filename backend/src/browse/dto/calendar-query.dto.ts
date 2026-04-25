import { IsString } from 'class-validator';

/**
 * GET /projects/:projectId/calendar 쿼리 — 조회 대상 월.
 * docs/api/04-browse.md §1 — `month=YYYY-MM`.
 *
 * 형식 검증은 BrowseService 가 단독으로 수행한다 (INVALID_MONTH_FORMAT 코드 일관성).
 * DTO 단계에서 @Matches 같은 강한 검증을 두면 ValidationPipe 가 먼저 거절해 `VALIDATION_FAILED` 코드가
 * 나가는데, 이는 docs SoT (도메인별 비즈니스 코드)와 어긋난다.
 */
export class CalendarQueryDto {
  @IsString()
  month!: string;
}
