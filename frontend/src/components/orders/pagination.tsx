"use client";

// 주문 도메인 공유 페이지네이션 — 09-admin·08-orders-user 양쪽에서 사용.
// 1라운드 검증에서 admin/_components/admin-pagination을 다른 라우트(orders)가 직접
// import하는 frontend.md §1·§2.2 위배(컨벤션: _components/는 그 페이지 전용)로 잡혀
// components/orders/로 추출. 09-admin은 import 경로만 변경.
//
// 단순 형태(이전 · N/M · 다음) — 8건 mock 기준이면 numbered는 과해 보이고,
// 운영자·사용자 양쪽 모두 페이지 수 직관 표시가 더 중요하다는 09 결정 그대로.

import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  offset: number;
  pageSize: number;
  total: number;
  onOffsetChange: (next: number) => void;
  ariaLabel?: string;
}

export function OrdersPagination({
  offset,
  pageSize,
  total,
  onOffsetChange,
  ariaLabel = "주문 목록 페이지",
}: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.floor(offset / pageSize) + 1;
  const canPrev = offset > 0;
  const canNext = offset + pageSize < total;

  // 페이지가 1개뿐이면 페이지네이션 비표시 — 시각적 잡음 줄이기.
  if (totalPages <= 1) return null;

  return (
    <nav className="diet-admin-pagination" aria-label={ariaLabel}>
      <button
        type="button"
        className="diet-admin-pagination-btn"
        onClick={() => onOffsetChange(Math.max(offset - pageSize, 0))}
        disabled={!canPrev}
        aria-label="이전 페이지"
      >
        <ChevronLeft size={16} strokeWidth={1.7} />
        이전
      </button>
      <span className="diet-admin-pagination-info tabular-nums">
        {currentPage} / {totalPages}
      </span>
      <button
        type="button"
        className="diet-admin-pagination-btn"
        onClick={() => onOffsetChange(offset + pageSize)}
        disabled={!canNext}
        aria-label="다음 페이지"
      >
        다음
        <ChevronRight size={16} strokeWidth={1.7} />
      </button>
    </nav>
  );
}
