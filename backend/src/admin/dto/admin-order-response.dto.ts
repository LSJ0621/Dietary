import { Order, OrderStatus } from '@prisma/client';
import { OrderStatusCounts } from '../../order/dto/order-response.dto';
import { OrderSnapshot } from '../../order/snapshot/order-snapshot.types';

/**
 * 관리자 시점 응답 — docs/api/06-admin.md §2~§4.
 *
 * 사용자 시점(05)과의 결정적 차이:
 *  - snapshot 전체를 그대로 노출 (orderMetadata · cover · dailyPages · summary 모두).
 *  - cover/summary 를 top-level 로 따로 끌어내지 않는다 (snapshot 안에 그대로 있음).
 *
 * snapshot 노출 정책 비교는 docs/api/05-order.md §"snapshot 노출 정책 (3단계)" 참조.
 */
export interface AdminOrderResponseDto {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  // 주문 수량(권). 본체 컬럼 — snapshot 외부.
  quantity: number;
  status: OrderStatus;
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  /** ERD 04 §3 트리 그대로 (서버 원본 *SourcePath 포함) */
  snapshot: OrderSnapshot;
}

/** 목록 항목 — docs/api/06-admin.md §1. 사용자 시점 목록과 동일 모양. */
export interface AdminOrderListItemDto {
  id: string;
  projectId: string;
  projectName: string;
  rangeStart: string;
  rangeEnd: string;
  quantity: number;
  status: OrderStatus;
  createdAt: string;
  /** 가장 최근 일괄 ZIP에서 실패한 경우의 ErrorCode. 성공 또는 미시도 시 null. */
  lastExportFailureCode: string | null;
  /** 위 실패 발생 ISO 시각. 성공 또는 미시도 시 null. */
  lastExportFailureAt: string | null;
}

/**
 * 관리자 목록 응답 — docs §1 + BE-AD1 보강.
 * counts 모양은 사용자 시점(OrderListResponseDto)과 동일 — OrderStatusCounts 재사용.
 */
export interface AdminOrderListResponseDto {
  total: number;
  items: AdminOrderListItemDto[];
  counts: OrderStatusCounts;
}

/** Prisma @db.Date(UTC 자정) → 'YYYY-MM-DD' */
function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Order 본체 + snapshot 을 관리자 시점 응답으로 매핑.
 * snapshot 은 Json 타입이라 호출자가 OrderSnapshot 으로 캐스팅해서 넘긴다.
 *
 * 주의 — ADR-0005 불변성: snapshot 객체를 가공하지 않고 그대로 노출한다.
 */
export function toAdminOrderResponse(
  order: Order,
  snapshot: OrderSnapshot,
): AdminOrderResponseDto {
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
    snapshot,
  };
}

/** 목록용 — Order + Project.name join */
export function toAdminOrderListItem(
  order: Order & { project: { name: string } },
): AdminOrderListItemDto {
  return {
    id: order.id,
    projectId: order.projectId,
    projectName: order.project.name,
    rangeStart: formatDateOnly(order.rangeStart),
    rangeEnd: formatDateOnly(order.rangeEnd),
    quantity: order.quantity,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    lastExportFailureCode: order.lastExportFailureCode ?? null,
    lastExportFailureAt: order.lastExportFailureAt
      ? order.lastExportFailureAt.toISOString()
      : null,
  };
}
