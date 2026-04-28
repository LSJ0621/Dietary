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
  AdminOrderSnapshot,
  ExportZipResult,
} from "@/lib/types/admin";
import {
  findMockAdminOrder,
  listMockAdminOrders,
  mockComplete,
  mockExportOrderZip,
  mockStartProcessing,
} from "@/lib/mock/admin";
import {
  adaptDailyPagesFromBackend,
  type BackendSnapshotDailyPage,
} from "./book-preview";
import { apiFetch, BusinessError, shouldUseMock } from "./client";

// BE-B2 적응 — 백엔드 AdminOrderDetail.snapshot은 dailyPages 안 meals가 BE 키 모양.
// 한 곳(book-preview.ts adaptDailyPagesFromBackend)에서만 변환하도록 위임.
function adaptDetailFromBackend(raw: AdminOrderDetail): AdminOrderDetail {
  // raw.snapshot.dailyPages는 BackendSnapshotDailyPage[]로 들어옴.
  // FE 내부 모양으로 변환 후 동일 타입으로 캐스팅 — consumer는 imagePath/foodName 그대로.
  const dailyPages = adaptDailyPagesFromBackend(
    raw.snapshot.dailyPages as unknown as BackendSnapshotDailyPage[],
  );
  const snapshot: AdminOrderSnapshot = {
    ...raw.snapshot,
    dailyPages,
  };
  return { ...raw, snapshot };
}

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

// 상세 — 404(ORDER_NOT_FOUND)면 null. page.tsx가 notFound() 호출.
// mock은 직접 null을 반환, 실 백엔드는 BusinessError를 catch해서 null로 매핑.
export async function getAdminOrder(
  id: string,
): Promise<AdminOrderDetail | null> {
  if (shouldUseMock()) {
    return findMockAdminOrder(id);
  }
  try {
    const res = await apiFetch(`/admin/orders/${id}`);
    const raw = (await res.json()) as AdminOrderDetail;
    // BE-B2 — snapshot.dailyPages.meals 키명을 FE 내부 Meal로 정규화.
    return adaptDetailFromBackend(raw);
  } catch (err) {
    if (err instanceof BusinessError && err.code === "ORDER_NOT_FOUND") {
      return null;
    }
    throw err;
  }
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
// 성공: { blob, filename }. 실패: BusinessError.
export async function exportOrderZip(
  id: string,
  caseId?: string,
): Promise<ExportZipResult> {
  if (shouldUseMock()) {
    return mockExportOrderZip(id, caseId);
  }
  // SSR/CSR base 분기는 client.ts apiFetch와 동일 정책 (docker compose 네트워크).
  // ZIP 다운로드는 브라우저에서만 트리거되므로 NEXT_PUBLIC_API_URL이 정상 작동하지만
  // 일관성을 위해 typeof window 분기 유지.
  const base =
    typeof window === "undefined"
      ? process.env.INTERNAL_API_URL ?? "http://localhost:3001/api"
      : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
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
    throw new BusinessError(code, res.status);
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

