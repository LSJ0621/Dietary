// 08-orders-user 화면이 호출하는 API 래퍼.
// 백엔드 붙으면 shouldUseMock() 분기만 dead branch가 되어 자연스럽게 정리된다.
//
// 명세 §6 데이터 출처 매핑:
//   listOrders   → GET /orders?status&limit&offset (createdAt desc 고정 — 정렬 UI X)
//   getOrder     → GET /orders/{id} (cover + summary, dailyPages X)
//   cancelOrder  → PATCH /orders/{id}/cancel (pending에서만)
//
// 04-book의 `createOrder`·`checkUnprocessedOrders`·내부 `listOrders`는 별도 파일
// (`lib/api/book-preview.ts`)에 그대로 둔다 — 04-book은 책 미리보기 도메인의 도구로 남고,
// 본 파일은 "이미 만든 주문" 관리 도메인의 도구로 분리.

import type {
  OrderDetail,
  OrderListResponse,
  OrderStatus,
} from "@/lib/types/order";
import {
  cancelMockOrder,
  getMockUserOrder,
  listMockUserOrders,
} from "@/lib/mock/orders";
import { apiFetch, BusinessError, shouldUseMock } from "./client";

interface ListOpts {
  status?: OrderStatus;
  limit?: number;
  offset?: number;
  caseId?: string;
}

// 목록
export async function listOrders(opts: ListOpts = {}): Promise<OrderListResponse> {
  if (shouldUseMock()) {
    return listMockUserOrders(opts);
  }
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.limit !== undefined) params.set("limit", String(opts.limit));
  if (opts.offset !== undefined) params.set("offset", String(opts.offset));
  const qs = params.toString();
  const res = await apiFetch(`/orders${qs ? `?${qs}` : ""}`);
  return (await res.json()) as OrderListResponse;
}

// 상세 — 404(ORDER_NOT_FOUND)면 null. page.tsx가 notFound() 호출.
// mock도 동일하게 BusinessError("ORDER_NOT_FOUND")를 throw하므로 분기 일관.
export async function getOrder(id: string): Promise<OrderDetail | null> {
  if (shouldUseMock()) {
    try {
      return await getMockUserOrder(id);
    } catch (err) {
      if (err instanceof BusinessError && err.code === "ORDER_NOT_FOUND") {
        return null;
      }
      throw err;
    }
  }
  try {
    const res = await apiFetch(`/orders/${id}`);
    return (await res.json()) as OrderDetail;
  } catch (err) {
    if (err instanceof BusinessError && err.code === "ORDER_NOT_FOUND") {
      return null;
    }
    throw err;
  }
}

// 취소 — pending → cancelled 전이. 다른 상태에서는 INVALID_STATUS_TRANSITION(409).
export async function cancelOrder(id: string): Promise<OrderDetail> {
  if (shouldUseMock()) {
    return cancelMockOrder(id);
  }
  const res = await apiFetch(`/orders/${id}/cancel`, { method: "PATCH" });
  return (await res.json()) as OrderDetail;
}

