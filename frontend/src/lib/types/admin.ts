// 09-admin — 관리자 화면이 사용하는 타입.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).
//
// 명세 §6 데이터 출처 매핑:
//   - listAdminOrders → AdminOrderListResponse (목록 메타만)
//   - getAdminOrder    → AdminOrderDetail (snapshot 전체 포함)
//
// 사용자 시점(types/order.ts)과 분리 — 본 화면만 snapshot.dailyPages를 받기 때문.
// API 06 §2 "snapshot은 박제된 그대로 응답에 포함" 원칙대로 변환 없이 전달.

import type { OrderStatus } from "./order";
import type { SnapshotCover, SnapshotSummary } from "./book-preview";
import type { Meal } from "./project";

// `GET /admin/orders` 리스트 항목 — 사용자 시점(OrderListItem)에 projectName이 평면화돼 있음.
export interface AdminOrderListItem {
  id: string;
  projectId: string;
  projectName: string;
  rangeStart: string; // YYYY-MM-DD
  rangeEnd: string;
  status: OrderStatus;
  createdAt: string; // ISO
}

// 4종 status별 카운트 — BE-AD1(09 §11) · BE-OU1(08 §11) 공용 모양.
// 단일 진실은 types/order.ts의 OrderStatusCounts. 본 파일은 호환을 위해 재export.
import type { OrderStatusCounts } from "./order";
export type { OrderStatusCounts } from "./order";

// `GET /admin/orders` 페이지네이션 응답.
// BE-AD1 — counts 객체 추가. 4번 호출 → 1번으로 절감.
export interface AdminOrderListResponse {
  total: number;
  items: AdminOrderListItem[];
  counts: OrderStatusCounts;
}

// 정렬 옵션 — API 06 §1: createdAt 한 가지만 허용.
export type AdminOrderSort = "createdAt:asc" | "createdAt:desc";

// 목록 쿼리 파라미터 — RSC와 Client 양쪽이 공유.
export interface AdminOrderListQuery {
  status?: OrderStatus;
  sort?: AdminOrderSort;
  limit?: number;
  offset?: number;
}

// dailyPages[].meals — book-preview SnapshotDailyPage와 동일 모양.
// 본 화면은 snapshot.dailyPages를 그대로 받으므로 동일 타입을 차용.
export interface AdminDailyPage {
  date: string;
  weight: number | null;
  reflection: string | null;
  meals: {
    breakfast: Meal | null;
    lunch: Meal | null;
    dinner: Meal | null;
    snack: Meal | null;
  };
}

// snapshot 전체 — ERD 04 §3 트리 그대로.
// 본 화면(관리자 시점)에서만 dailyPages가 노출된다 (API 06 §2 vs API 05).
export interface AdminOrderSnapshot {
  // ERD 04 §3 — 키명 그대로 미러. 키 추가/삭제 시 같은 커밋에서 갱신.
  orderMetadata: {
    createdAt: string;
    projectId: string;
    projectName: string;
    projectPeriod: { startDate: string; endDate: string };
    orderRange: { startDate: string; endDate: string };
  };
  cover: SnapshotCover;
  dailyPages: AdminDailyPage[];
  summary: SnapshotSummary;
}

// `GET /admin/orders/{id}` 응답 — Order 본체 + snapshot 전체.
export interface AdminOrderDetail {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  status: OrderStatus;
  // 상태 전이 타임스탬프 — null이면 아직 도달 X. timeline에 사용.
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  snapshot: AdminOrderSnapshot;
}

// `GET /admin/orders/{id}/export` 응답 — 클라이언트가 받는 형태.
// 실제 백엔드 응답은 ZIP 바이너리 + Content-Disposition 헤더지만,
// API 래퍼가 두 정보를 묶어서 반환한다.
export interface ExportZipResult {
  blob: Blob;
  filename: string;
}
