// 04-book-preview — 미처리 주문 시나리오 mock.
// §5.5: 마지막 페이지 "주문하기" 버튼 비활성 자리 유지 + 안내 노출 검증용.
//
// caseId 토글:
//   "has-unprocessed-pending"    → status=pending 주문 1건
//   "has-unprocessed-processing" → status=processing 주문 1건
//   기본                         → 미처리 0건

import type { Order, OrderListItem, OrderStatus } from "@/lib/types/order";

function buildPendingOrder(projectId: string): OrderListItem {
  return {
    id: "mock-order-pending-001",
    projectId,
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
    status: "processing",
    rangeStart: "2026-02-01",
    rangeEnd: "2026-04-20",
    createdAt: "2026-04-22T09:10:00.000Z",
  };
}

// `GET /orders?projectId=&status=` 응답 시뮬.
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
  return { total: items.length, items };
}

// `POST /orders` 시뮬 — 200ms 후 가짜 주문 반환.
// 실제 라우팅은 /orders/{id}가 미구현이므로 호출자가 alert로 대체.
export async function createMockOrder(input: {
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
}): Promise<Order> {
  await new Promise((r) => setTimeout(r, 200));
  console.warn("[mock] POST /orders", input);
  return {
    id: `mock-order-${Date.now()}`,
    projectId: input.projectId,
    status: "pending",
    rangeStart: input.rangeStart,
    rangeEnd: input.rangeEnd,
    createdAt: new Date().toISOString(),
  };
}
