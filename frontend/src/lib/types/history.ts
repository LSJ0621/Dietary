// 03-history 화면 전용 타입.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).
// 03-history.md §6 + README §5 D3 — `GET /projects?status=completed` 응답 각 항목에
// `latestOrderStatus: enum | null`이 추가된 형태.

import type { OrderStatus } from "./order";
import type { Project } from "./project";

// 카드 1건 — Project + 최신 주문 상태(없으면 null)
// 별도 호출 없이 한 응답에서 같이 받음 (D3로 N+1 회피).
export interface CompletedProjectListItem extends Project {
  latestOrderStatus: OrderStatus | null;
}

// `GET /projects?status=completed&limit=12&offset=0` 응답 모양
export interface CompletedProjectListResponse {
  total: number;
  items: CompletedProjectListItem[];
}
