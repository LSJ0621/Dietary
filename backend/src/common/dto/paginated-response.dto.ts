/**
 * 목록 조회 공통 응답 모양.
 * docs/api/README §3.4 기준 — `{ total, items }`.
 */
export class PaginatedResponseDto<T> {
  total!: number;
  items!: T[];
}
