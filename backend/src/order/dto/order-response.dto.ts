import { Order, OrderStatus } from '@prisma/client';
import {
  OrderSnapshot,
  SnapshotCover,
  SnapshotSummary,
} from '../snapshot/order-snapshot.types';

/**
 * 사용자 시점 주문 응답 — docs/api/05-order.md §"응답 스키마 — Order".
 *
 * snapshot 노출 정책(docs §"snapshot 노출 정책"):
 *  - POST /orders, GET /orders/:id, PATCH /orders/:id/cancel 응답: cover + summary 만
 *  - dailyPages·orderMetadata·bookStructure 는 사용자 시점 응답에 포함하지 않는다.
 *
 * weightSeries 는 summary 의 일부지만, docs §1 응답 예시에 빠져 있다.
 *  → 사용자 시점 응답에서는 cover.startWeight·endWeight + summary.weightChange 만 노출하고
 *    weightSeries 는 제외한다(페이로드 절감, docs 예시 SoT).
 */
export interface OrderUserCover {
  title: string;
  period: string;
  coverSourcePath: string | null;
  startWeight: number | null;
  endWeight: number | null;
}

/**
 * 사용자 시점 요약 통계 — 08-orders-user §5.7.
 *
 * nullable 정책(거짓 0 fallback 차단):
 *  - weightChange: 체중 기록 0건이면 null (산출 불가)
 *  - averageCalories: 끼니 0건이면 null
 *  - averageMacros: 끼니 0건이면 객체 전체 null. 일부 영양소만 누락이면 average() 가 0 으로 수렴(기존)
 *
 * snapshot 박제 시점에 결정되며 ADR-0005 에 따라 이후 수정 X.
 * 프론트는 null → "—" 표시(이미 분기 구현됨).
 */
export interface OrderUserSummary {
  totalRecordedDays: number;
  averageCalories: number | null;
  averageMacros: { carbs: number; protein: number; fat: number } | null;
  weightChange: number | null;
}

export interface OrderResponseDto {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  // 주문 수량(권). 본체 컬럼 — snapshot에 박제하지 않음(ADR-0005).
  quantity: number;
  status: OrderStatus;
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  cover: OrderUserCover;
  summary: OrderUserSummary;
}

/**
 * 목록 응답 항목 — docs §2. cover·summary·*At 제외, projectName 추가.
 *
 * BE-OU2(08-orders-user §11) — coverThumbnailPath 평면화.
 *  - snapshot.cover.coverSourcePath 단일 출처 (snapshot 박제 시점에 결정된 표지).
 *  - 목록 카드 표지 노출용. 카드별 N+1(상세 호출) 회피 목적.
 *  - snapshot 미설정/cover 누락/coverSourcePath null 모두 동일하게 null 매핑.
 */
export interface OrderListItemDto {
  id: string;
  projectId: string;
  projectName: string;
  coverThumbnailPath: string | null;
  rangeStart: string;
  rangeEnd: string;
  quantity: number;
  status: OrderStatus;
  createdAt: string;
}

/** 4종 status별 카운트 — BE-OU1(08 §11) · BE-AD1(09 §11) 공용 모양 */
export interface OrderStatusCounts {
  pending: number;
  processing: number;
  completed: number;
  cancelled: number;
}

/**
 * 목록 응답 — docs §2 + BE-OU1 보강.
 * PaginatedResponseDto<OrderListItemDto>를 확장해 counts 필드 추가.
 *  - 칩 라벨에 4종 카운트 노출 (사용자 시점 08 §5.1).
 *  - status 필터 무관하게 baseWhere(projectId 필터만 적용)에서 산출.
 */
export interface OrderListResponseDto {
  total: number;
  items: OrderListItemDto[];
  counts: OrderStatusCounts;
}

/** Prisma @db.Date(UTC 자정) → 'YYYY-MM-DD' */
export function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Order 본체 + snapshot 에서 사용자 시점 응답으로 매핑.
 * snapshot 은 Json 타입이라 호출자가 OrderSnapshot 으로 캐스팅해서 넘긴다.
 */
export function toOrderResponse(order: Order, snapshot: OrderSnapshot): OrderResponseDto {
  return {
    id: order.id,
    projectId: order.projectId,
    rangeStart: formatDateOnly(order.rangeStart),
    rangeEnd: formatDateOnly(order.rangeEnd),
    quantity: order.quantity,
    status: order.status,
    processingAt: order.processingAt ? order.processingAt.toISOString() : null,
    completedAt: order.completedAt ? order.completedAt.toISOString() : null,
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    cover: pickCover(snapshot.cover),
    summary: pickSummary(snapshot.summary),
  };
}

/**
 * 목록용 — Order + Project.name + snapshot.cover.coverSourcePath 평면화.
 * snapshot은 Json이라 unknown으로 받아 안전하게 좁힌다(런타임 모양 검증 X — 박제 신뢰).
 */
export function toOrderListItem(
  order: Order & { project: { name: string } },
): OrderListItemDto {
  return {
    id: order.id,
    projectId: order.projectId,
    projectName: order.project.name,
    coverThumbnailPath: extractCoverThumbnailPath(order.snapshot),
    rangeStart: formatDateOnly(order.rangeStart),
    rangeEnd: formatDateOnly(order.rangeEnd),
    quantity: order.quantity,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
  };
}

/**
 * snapshot에서 coverSourcePath 안전 추출 — BE-OU2.
 * snapshot이 모양과 다르더라도 절대 throw하지 않는다(목록은 부분 실패에 강해야 함).
 */
function extractCoverThumbnailPath(snapshot: unknown): string | null {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const cover = (snapshot as { cover?: unknown }).cover;
  if (!cover || typeof cover !== 'object') return null;
  const path = (cover as { coverSourcePath?: unknown }).coverSourcePath;
  return typeof path === 'string' ? path : null;
}

function pickCover(c: SnapshotCover): OrderUserCover {
  return {
    title: c.title,
    period: c.period,
    coverSourcePath: c.coverSourcePath,
    startWeight: c.startWeight,
    endWeight: c.endWeight,
  };
}

function pickSummary(s: SnapshotSummary): OrderUserSummary {
  // docs 예시상 사용자 응답에는 weightSeries 미포함
  return {
    totalRecordedDays: s.totalRecordedDays,
    averageCalories: s.averageCalories,
    averageMacros: s.averageMacros,
    weightChange: s.weightChange,
  };
}
