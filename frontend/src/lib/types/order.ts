// 주문(Order) 도메인 타입 — 04-book-preview / 08-orders-user 화면 공유.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).

import type { SnapshotCover, SnapshotSummary } from "./book-preview";

export type OrderStatus = "pending" | "processing" | "completed" | "cancelled";

// 미처리 = pending | processing — 04 §5.5 비활성 안내용
export const UNPROCESSED_STATUSES: OrderStatus[] = ["pending", "processing"];

// 00-layout §6.2 — 주문 상태 4종 라벨 (관리자/일반 행정 톤).
// 09-admin·08-orders-user 화면이 이 라벨을 사용. OrderStatusBadge가 import해 단일 진실로 삼는다.
// (03-history는 카드 도메인 톤이 다르므로 — `책 주문 완료`/`취소됨` — 별도 매핑을 유지.)
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "접수",
  processing: "처리 중",
  completed: "완료",
  cancelled: "취소",
};

// `GET /orders` 리스트 항목 (사용자 시점 — 08 §5.3 카드 표시 필드).
// 08 §11 BE-OU2 — projectName · coverThumbnailPath 평면화. 백엔드 보강 후 자연스럽게 1:1 매칭.
export interface OrderListItem {
  id: string;
  projectId: string;
  projectName: string;
  coverThumbnailPath: string | null;
  status: OrderStatus;
  rangeStart: string; // YYYY-MM-DD
  rangeEnd: string;
  // 주문 권수 (본체 컬럼)
  quantity: number;
  createdAt: string; // ISO
}

// 4종 status별 카운트 — BE-OU1(08 §11) · BE-AD1(09 §11) 공용 모양.
// 백엔드 OrderStatusCounts 와 1:1 미러 (수동 동기화 — frontend.md §4.2).
// admin.ts가 본 타입을 재export 한다(이전 코드 호환).
export interface OrderStatusCounts {
  pending: number;
  processing: number;
  completed: number;
  cancelled: number;
}

// `GET /orders` 페이지네이션 응답.
// BE-OU1(08 §11) — counts 객체 추가. 칩 라벨 4번 호출 → 1번으로 절감.
export interface OrderListResponse {
  total: number;
  items: OrderListItem[];
  counts: OrderStatusCounts;
}

// `POST /orders` 생성 응답 (라우팅용 id만 우선 — 상세 필드는 OrderDetail에서 풀어냄).
export interface Order {
  id: string;
  projectId: string;
  status: OrderStatus;
  rangeStart: string;
  rangeEnd: string;
  quantity: number;
  createdAt: string;
}

// `GET /orders/{id}` 응답 — 사용자 시점 상세.
// admin과 다른 점:
//   - dailyPages 없음 (08 §10 NON-GOAL · API 05 §"snapshot 노출 정책")
//   - cover + summary만 포함
//   - summary에서 weightSeries는 사용자 시점 응답에 없음 (08 §5.7) — 본 타입은 cover/summary 그대로 둠
//     (해당 필드는 컴포넌트가 옵셔널로 무시)
export interface OrderDetail {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  quantity: number;
  status: OrderStatus;
  // 상태 전이 타임스탬프 — null이면 아직 도달 X. timeline에 사용.
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  // snapshot 노출 — cover + summary만 (dailyPages X)
  cover: SnapshotCover;
  summary: SnapshotSummary;
}
