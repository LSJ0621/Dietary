// 09-admin — 관리자 화면이 호출하는 API 래퍼.
// 모든 함수가 shouldUseMock() 분기 — 백엔드 붙으면 dead branch 정리.
//
// 명세 §6 데이터 출처 매핑:
//   listAdminOrders   → GET /admin/orders?status&sort&limit&offset
//   getAdminOrder     → GET /admin/orders/{id}
//   startProcessing   → PATCH /admin/orders/{id}/start-processing
//   completeOrder     → PATCH /admin/orders/{id}/complete
//   exportOrderZip    → GET /admin/orders/{id}/export (Blob 응답 — 별도 fetch)

import type {
  AdminOrderDetail,
  AdminOrderListQuery,
  AdminOrderListResponse,
  ExportZipResult,
} from "@/lib/types/admin";
import {
  findMockAdminOrder,
  listMockAdminOrders,
  mockComplete,
  mockExportOrderZip,
  mockStartProcessing,
} from "@/lib/mock/admin";
import { MockBusinessError } from "@/lib/mock/entry-form";
import { apiFetch, shouldUseMock } from "./client";

// 목록
export async function listAdminOrders(
  query: AdminOrderListQuery = {},
  caseId?: string,
): Promise<AdminOrderListResponse> {
  if (shouldUseMock()) {
    return listMockAdminOrders(query, caseId);
  }
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.sort) params.set("sort", query.sort);
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.offset !== undefined) params.set("offset", String(query.offset));
  const qs = params.toString();
  const res = await apiFetch(`/admin/orders${qs ? `?${qs}` : ""}`);
  return (await res.json()) as AdminOrderListResponse;
}

// 상세 — 404면 null. page.tsx가 notFound() 호출.
export async function getAdminOrder(
  id: string,
): Promise<AdminOrderDetail | null> {
  if (shouldUseMock()) {
    return findMockAdminOrder(id);
  }
  // 비-2xx에서 throw하지만 status를 호출자가 알 수 없는 한계 — BE-AD5 후보로 정리.
  const res = await apiFetch(`/admin/orders/${id}`);
  if (res.status === 404) return null;
  return (await res.json()) as AdminOrderDetail;
}

// 상태 전이
export async function startProcessing(id: string): Promise<AdminOrderDetail> {
  if (shouldUseMock()) {
    return mockStartProcessing(id);
  }
  const res = await apiFetch(`/admin/orders/${id}/start-processing`, {
    method: "PATCH",
  });
  return (await res.json()) as AdminOrderDetail;
}

export async function completeOrder(id: string): Promise<AdminOrderDetail> {
  if (shouldUseMock()) {
    return mockComplete(id);
  }
  const res = await apiFetch(`/admin/orders/${id}/complete`, {
    method: "PATCH",
  });
  return (await res.json()) as AdminOrderDetail;
}

// ZIP 익스포트 — 응답이 ZIP Blob이라 apiFetch(JSON 가정)와 분리해 처리.
// 성공: { blob, filename }. 실패: MockBusinessError.
export async function exportOrderZip(
  id: string,
  caseId?: string,
): Promise<ExportZipResult> {
  if (shouldUseMock()) {
    return mockExportOrderZip(id, caseId);
  }
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
  const res = await fetch(`${base}/admin/orders/${id}/export`, {
    method: "GET",
    headers: { Accept: "application/zip" },
  });
  if (!res.ok) {
    let code = "EXPORT_FAILED";
    try {
      const body = (await res.json()) as { code?: string };
      if (body.code) code = body.code;
    } catch {
      // body가 JSON이 아니면 EXPORT_FAILED로 간주
    }
    throw new MockBusinessError(code, res.status);
  }
  const blob = await res.blob();
  const filename = parseFilenameFromDisposition(
    res.headers.get("Content-Disposition"),
    `order-${id}.zip`,
  );
  return { blob, filename };
}

// `Content-Disposition: attachment; filename="order-xxx.zip"`에서 파일명 추출.
function parseFilenameFromDisposition(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback;
  const star = /filename\*=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      return star[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  if (plain?.[1]) return plain[1];
  return fallback;
}

// 외부에서 ErrorCode 식별을 위해 재export.
export { MockBusinessError };
