// 사용자 시점 주문 mock — 08-orders-user 화면(`/orders`·`/orders/{id}`)이 사용.
//
// 단일 진실 정책:
//   - 09-admin이 도입한 globalThis 싱글턴 시드 풀(`mock/admin.ts`의 ORDER_SEEDS)를 그대로 import.
//     같은 주문이 admin/사용자 양쪽 화면에서 같은 데이터로 보이도록 한다(BE-OU2 회피의 mock 단계 대응).
//   - 04-book의 주문 확정(`createMockOrder`)도 같은 시드 풀에 push — 주문 확정 후 /orders/{id} 정식
//     상세 페이지에 도착했을 때 NotFound가 아닌 방금 만든 주문이 떠야 한다.
//   - cancel은 admin 시드 풀의 status를 mutate (mockComplete/mockStartProcessing 패턴).
//
// 04-book의 미처리 시나리오(`listMockOrdersByStatus`)는 그대로 유지 — caseId 토글 케이스가
// 본 mock 풀과는 독립적으로 작동(별도 시드 객체)해야 진입 안내 검증이 깔끔.

import type {
  Order,
  OrderDetail,
  OrderListItem,
  OrderListResponse,
  OrderStatus,
  OrderStatusCounts,
} from "@/lib/types/order";
import {
  cancelMockAdminSeed,
  getOrCreateAdminSeedPool,
  pushMockAdminSeed,
  toMockUserOrderDetail,
  toMockUserOrderListItem,
  type OrderSeed,
} from "./admin";
import { BusinessError } from "@/lib/api/client";

// ── 04-book 미처리 안내용 — 기존 호출부 호환 유지 ─────────────────
// caseId 토글:
//   "has-unprocessed-pending"    → status=pending 주문 1건
//   "has-unprocessed-processing" → status=processing 주문 1건
//   기본                         → 미처리 0건
//
// 본 함수는 admin 시드 풀과 격리 — 04 §5.5 비활성 자리 유지 안내만 검증.

function buildPendingOrder(projectId: string): OrderListItem {
  return {
    id: "mock-order-pending-001",
    projectId,
    projectName: "2026 봄 다이어트",
    coverThumbnailPath: null,
    status: "pending",
    rangeStart: "2026-02-01",
    rangeEnd: "2026-04-25",
    createdAt: "2026-04-25T13:24:00.000Z",
  };
}

function buildProcessingOrder(projectId: string): OrderListItem {
  return {
    id: "mock-order-processing-001",
    projectId,
    projectName: "2026 봄 다이어트",
    coverThumbnailPath: null,
    status: "processing",
    rangeStart: "2026-02-01",
    rangeEnd: "2026-04-20",
    createdAt: "2026-04-22T09:10:00.000Z",
  };
}

// `GET /orders?projectId=&status=` 응답 시뮬 — 04-book §5.5 미처리 체크 전용.
// 본 함수는 04-book의 미처리 체크에만 쓰이므로 counts는 의미 없지만, 응답 모양 정합을 위해
// status별로 0/1만 채워준다(호출자는 total만 본다).
export function listMockOrdersByStatus(
  projectId: string,
  status: OrderStatus,
  caseId: string | undefined,
) {
  const items: OrderListItem[] = [];
  if (caseId === "has-unprocessed-pending" && status === "pending") {
    items.push(buildPendingOrder(projectId));
  }
  if (caseId === "has-unprocessed-processing" && status === "processing") {
    items.push(buildProcessingOrder(projectId));
  }
  const counts: OrderStatusCounts = {
    pending: 0,
    processing: 0,
    completed: 0,
    cancelled: 0,
  };
  counts[status] = items.length;
  return { total: items.length, items, counts };
}

// ── 사용자 시점 주문 목록·상세 (08-orders-user) ─────────────────

interface ListOpts {
  status?: OrderStatus;
  limit?: number;
  offset?: number;
  caseId?: string;
}

// `GET /orders` — admin 시드 풀을 사용자 시점 list item으로 변환.
// 정렬은 createdAt 내림차순 고정(08 §10 — 정렬 UI X).
//
// BE-OU1 — counts는 status 필터 무관하게 baseWhere(deletedAt만)에서 산출.
// 칩 라벨에 4종이 모두 표시돼야 하므로 현재 활성 칩 외 카운트도 노출 필요.
export function listMockUserOrders(opts: ListOpts = {}): OrderListResponse {
  if (opts.caseId === "empty") {
    return { total: 0, items: [], counts: emptyCounts() };
  }
  const pool = getOrCreateAdminSeedPool();
  // counts는 풀 전체에서 산출 (status 필터 무관)
  const counts = countSeedsByStatus(pool);
  const filtered = opts.status
    ? pool.filter((s) => s.status === opts.status)
    : pool;
  const sorted = [...filtered].sort((a, b) =>
    a.createdAt > b.createdAt ? -1 : a.createdAt < b.createdAt ? 1 : 0,
  );
  const offset = opts.offset ?? 0;
  const limit = opts.limit ?? 12;
  const items = sorted.slice(offset, offset + limit).map(toMockUserOrderListItem);
  return { total: sorted.length, items, counts };
}

// 4종 카운트 — 풀 1회 순회로 모두 채움.
function countSeedsByStatus(pool: ReadonlyArray<{ status: OrderStatus }>): OrderStatusCounts {
  const c = emptyCounts();
  for (const s of pool) c[s.status]++;
  return c;
}

function emptyCounts(): OrderStatusCounts {
  return { pending: 0, processing: 0, completed: 0, cancelled: 0 };
}

// `GET /orders/{id}` — admin 시드 → 사용자 시점 detail (cover+summary, dailyPages X).
export function getMockUserOrder(id: string): OrderDetail | null {
  return toMockUserOrderDetail(id);
}

// `PATCH /orders/{id}/cancel` — admin 시드 풀의 status를 pending → cancelled로 mutate.
// pending 외의 상태에서는 INVALID_STATUS_TRANSITION(409). 09 mockComplete 패턴 답습.
export async function cancelMockOrder(id: string): Promise<OrderDetail> {
  await new Promise((r) => setTimeout(r, 250));
  const result = cancelMockAdminSeed(id);
  if (result === "not-found") {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  if (result === "invalid-transition") {
    throw new BusinessError(
      "INVALID_STATUS_TRANSITION",
      409,
      "이미 처리가 시작돼서 취소할 수 없어요.",
    );
  }
  const detail = getMockUserOrder(id);
  if (!detail) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  return detail;
}

// `POST /orders` 시뮬 — admin 시드 풀에 새 주문을 push.
// 04-book의 주문 확정 → /orders/{id} 정식 상세 도착 회귀를 보장하기 위함.
export async function createMockOrder(input: {
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
}): Promise<Order> {
  await new Promise((r) => setTimeout(r, 200));
  const id = `mock-order-${Date.now()}`;
  const createdAt = new Date().toISOString();
  const seed: OrderSeed = {
    id,
    projectId: input.projectId,
    rangeStart: input.rangeStart,
    rangeEnd: input.rangeEnd,
    status: "pending",
    createdAt,
  };
  pushMockAdminSeed(seed);
  return {
    id,
    projectId: input.projectId,
    status: "pending",
    rangeStart: input.rangeStart,
    rangeEnd: input.rangeEnd,
    createdAt,
  };
}
