import { PaginationDto } from '../../common/dto/pagination.dto';

/**
 * GET /projects/:projectId/entries 쿼리.
 * docs/api/02-daily-entry.md §2 — limit/offset 외 추가 파라미터 없음.
 * 별도 필드는 없지만 도메인 응집을 위해 얇은 클래스로 둠 (Project 패턴과 동일).
 */
export class ListEntriesQueryDto extends PaginationDto {}
