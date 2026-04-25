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

export interface OrderUserSummary {
  totalRecordedDays: number;
  averageCalories: number;
  averageMacros: { carbs: number; protein: number; fat: number };
  weightChange: number;
}

export interface OrderResponseDto {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  status: OrderStatus;
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  cover: OrderUserCover;
  summary: OrderUserSummary;
}

/** 목록 응답 항목 — docs §2. cover·summary·*At 제외, projectName 추가. */
export interface OrderListItemDto {
  id: string;
  projectId: string;
  projectName: string;
  rangeStart: string;
  rangeEnd: string;
  status: OrderStatus;
  createdAt: string;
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
    status: order.status,
    processingAt: order.processingAt ? order.processingAt.toISOString() : null,
    completedAt: order.completedAt ? order.completedAt.toISOString() : null,
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    cover: pickCover(snapshot.cover),
    summary: pickSummary(snapshot.summary),
  };
}

/** 목록용 — Order + Project 의 name 만 join 해서 들고 옴 */
export function toOrderListItem(
  order: Order & { project: { name: string } },
): OrderListItemDto {
  return {
    id: order.id,
    projectId: order.projectId,
    projectName: order.project.name,
    rangeStart: formatDateOnly(order.rangeStart),
    rangeEnd: formatDateOnly(order.rangeEnd),
    status: order.status,
    createdAt: order.createdAt.toISOString(),
  };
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
