// 04-book-preview 마지막 페이지 (§5.5).
// "이 책을 한 권으로 만들까요?" + "한 권으로 주문하기" + ADR-0005 풀이.
// 미처리 주문이 있으면 버튼 비활성으로 자리 유지 + 보조 안내 + 텍스트 링크.

"use client";

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";

interface Props {
  hasUnprocessedOrder: boolean;
  // 책 제목 — 헤딩 위계(h2) 영속을 위해 sr-only h2 노출.
  bookTitle: string;
  onOrderClick: () => void;
}

export function LastPage({ hasUnprocessedOrder, bookTitle, onOrderClick }: Props) {
  return (
    <article className="diet-book-page diet-book-last" aria-label="마지막 페이지">
      {/* 책 제목 sr-only h2 — 표지/일일/마지막 모든 페이지에 영속해 SR 위계 단절 방지 (UI/UX R3). */}
      <h2 className="sr-only">{bookTitle}</h2>
      <h3 className="diet-book-last-headline">이 책을 한 권으로 만들까요?</h3>

      <button
        type="button"
        className="diet-book-last-cta"
        onClick={onOrderClick}
        disabled={hasUnprocessedOrder}
        aria-disabled={hasUnprocessedOrder}
      >
        <BookOpen size={16} strokeWidth={1.7} />
        한 권으로 주문하기
      </button>

      {hasUnprocessedOrder ? (
        <div className="diet-book-last-note" role="status">
          <p>먼저 만들고 있는 책이 있어요.</p>
          <Link href="/orders" className="diet-book-last-link">
            그 책 보러 가기
            <ArrowRight size={14} strokeWidth={1.7} />
          </Link>
          {/* B5 — 비활성 상태에서도 ADR-0005 박제 카피를 함께 노출해 사용자가 박제 정책 학습 기회 유지. */}
          <p className="diet-book-last-policy">
            한 번 주문하면 이 시점의 내용이 그대로 책에 담겨요. 이후 기록을
            수정해도 이 주문엔 영향이 없습니다.
          </p>
        </div>
      ) : (
        <p className="diet-book-last-policy">
          한 번 주문하면 이 시점의 내용이 그대로 책에 담겨요. 이후 기록을
          수정해도 이 주문엔 영향이 없습니다.
        </p>
      )}
    </article>
  );
}
