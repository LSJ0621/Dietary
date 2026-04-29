/**
 * GET /admin/dashboard 응답 — docs/api/06-admin.md §6.
 *
 * 응답 모양·필드명은 docs SoT 와 1:1. 추가 필드 금지(backend.md §3.2 매핑 함수 한 곳에서 차단).
 *
 * 시간 범위는 모두 Asia/Seoul 기준 — service 가 KST 헬퍼로 단일 처리.
 *  - todayPending: 오늘(KST 00:00 이후) createdAt + status=pending
 *  - thisWeekCompleted: 이번 주 월요일 KST 00:00 이후 completedAt
 *  - weeklyTrend: 정확히 7개, 오늘 포함 최근 7일(오래된→오늘)
 */

export interface AdminDashboardKpiDto {
  /** 오늘 들어온 접수 건수 (createdAt 오늘 + status=pending) */
  todayPending: number;
  /** 누적 대기(status=pending). failedExportPending 포함 */
  totalPending: number;
  /** 누적 처리중(status=processing) */
  totalProcessing: number;
  /** 이번 주(월~지금) 완료 건수 (completedAt 기준) */
  thisWeekCompleted: number;
  /** 마지막 일괄 ZIP에서 실패한 채 pending 으로 남은 건수. */
  failedExportPending: number;
}

export interface WeeklyTrendItemDto {
  /** YYYY-MM-DD (KST 기준) */
  date: string;
  /** 그 날 createdAt 으로 들어온 주문 수 (status 무관) */
  pending: number;
  /** 그 날 completedAt 이 채워진 주문 수 */
  completed: number;
}

export interface AdminDashboardResponseDto {
  kpi: AdminDashboardKpiDto;
  /** 정확히 7개. 데이터 없는 날짜는 0/0 으로 채움. */
  weeklyTrend: WeeklyTrendItemDto[];
}
