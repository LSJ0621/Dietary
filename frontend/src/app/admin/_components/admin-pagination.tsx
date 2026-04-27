"use client";

// 09-admin §5.3 — 페이지네이션 (이전/다음 + 현재 페이지/전체 표시).
// 03-history "더 꺼내기" 패턴은 운영자 화면엔 부적합 — 숫자 페이지 컨트롤.
//
// 본 구현은 "이전 / 1 / 2 / ... / N / 다음" 같은 numbered가 아니라,
// 8건 mock에서 페이지가 1~2개라 numbered가 과해 보이는 점·운영자 화면이라 페이지 수 직관 표시가 더 중요한 점을 감안해
// "이전 페이지 · N / M · 다음 페이지" 형태로 단순화. 페이지 수가 늘어나면 numbered로 확장 가능.

import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  offset: number;
  pageSize: number;
  total: number;
  onOffsetChange: (next: number) => void;
}

export function AdminPagination({ offset, pageSize, total, onOffsetChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.floor(offset / pageSize) + 1;
  const canPrev = offset > 0;
  const canNext = offset + pageSize < total;

  // 페이지가 1개뿐이면 페이지네이션 비표시 — 시각적 잡음 줄이기.
  if (totalPages <= 1) return null;

  return (
    <nav className="diet-admin-pagination" aria-label="주문 목록 페이지">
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
