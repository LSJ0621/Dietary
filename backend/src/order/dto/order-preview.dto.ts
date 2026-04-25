import {
  OrderSnapshot,
  SnapshotCover,
  SnapshotDailyPage,
  SnapshotSummary,
} from '../snapshot/order-snapshot.types';

/**
 * GET /orders/preview 응답 — docs/api/05-order.md §4.
 *
 * 박제 X. 실시간 계산 결과를 docs/erd/04-order.md §3 snapshot 트리와 동일 구조로 반환.
 * 사용자 시점 응답과 달리 dailyPages 와 summary.weightSeries 까지 전부 노출한다.
 */
export interface OrderPreviewResponseDto {
  projectId: string;
  projectName: string;
  rangeStart: string;
  rangeEnd: string;
  cover: SnapshotCover;
  dailyPages: SnapshotDailyPage[];
  summary: SnapshotSummary;
}

/**
 * snapshot 빌더 결과 → 미리보기 응답 모양으로 변환.
 * orderMetadata 는 노출하지 않고, projectId·projectName·rangeStart·rangeEnd 만 평탄화해 노출.
 */
export function toPreviewResponse(snapshot: OrderSnapshot): OrderPreviewResponseDto {
  return {
    projectId: snapshot.orderMetadata.projectId,
    projectName: snapshot.orderMetadata.projectName,
    rangeStart: snapshot.orderMetadata.orderRange.startDate,
    rangeEnd: snapshot.orderMetadata.orderRange.endDate,
    cover: snapshot.cover,
    dailyPages: snapshot.dailyPages,
    summary: snapshot.summary,
  };
}
