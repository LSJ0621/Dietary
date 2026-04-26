// 주문(Order) 도메인 타입 — 04-book-preview / (향후) 05-orders 화면 공유.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).

export type OrderStatus = "pending" | "processing" | "completed" | "cancelled";

// 미처리 = pending | processing — 04 §5.5 비활성 안내용
export const UNPROCESSED_STATUSES: OrderStatus[] = ["pending", "processing"];

// `GET /orders` 리스트 항목 (목록용 최소 표시 필드)
export interface OrderListItem {
  id: string;
  projectId: string;
  status: OrderStatus;
  rangeStart: string; // YYYY-MM-DD
  rangeEnd: string;
  createdAt: string; // ISO
}

// `GET /orders` 페이지네이션 응답
export interface OrderListResponse {
  total: number;
  items: OrderListItem[];
}

// `POST /orders` 생성 응답 (라우팅용 id만 우선 — 상세 필드는 05 화면에서 확장)
export interface Order {
  id: string;
  projectId: string;
  status: OrderStatus;
  rangeStart: string;
  rangeEnd: string;
  createdAt: string;
}
