// 04-book-preview 페이지 네비게이션 (§5.4).
// 좌·우 화살표 + 진행 인디케이터. 키보드 ←/→·스와이프 처리는 부모(BookPreviewShell)에서.
// 본 컴포넌트는 시각·클릭만 책임.

"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  // 1-base — "23 / 42"
  current: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function PageNavigator({
  current,
  total,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: Props) {
  return (
    <nav className="diet-book-nav" aria-label="페이지 네비게이션">
      <button
        type="button"
        className="diet-book-nav-button"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="이전 페이지"
      >
        <ChevronLeft size={18} strokeWidth={1.8} />
        <span>이전</span>
      </button>
      <span className="diet-book-nav-progress tabular-nums">
        {current} / {total}
      </span>
      <button
        type="button"
        className="diet-book-nav-button"
        onClick={onNext}
        disabled={!canNext}
        aria-label="다음 페이지"
      >
        <span>다음</span>
        <ChevronRight size={18} strokeWidth={1.8} />
      </button>
    </nav>
  );
}
