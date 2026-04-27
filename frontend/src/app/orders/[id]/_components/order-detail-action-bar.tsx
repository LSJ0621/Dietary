// 08-orders-user §5.8 — 액션 바 (4분기).
//   pending    → "취소하기" (destructive 톤)
//   processing → 액션 없음 + 안내 "인쇄 준비 중이라 취소할 수 없어요."
//   completed  → "같은 책으로 다시 주문" → /book-preview prefill (FR-L2-O04)
//   cancelled  → "같은 책으로 다시 주문" → 동일
//
// 호출자(order-detail-shell)가 다이얼로그·라우팅을 책임 — 본 컴포넌트는 클릭 트리거만.

import { BookOpen, Loader2, X } from "lucide-react";
import type { OrderStatus } from "@/lib/types/order";

interface Props {
  status: OrderStatus;
  cancelling: boolean;
  onClickCancel: () => void;
  onClickReorder: () => void;
}

export function OrderDetailActionBar({
  status,
  cancelling,
  onClickCancel,
  onClickReorder,
}: Props) {
  if (status === "pending") {
    return (
      <div className="diet-admin-action-bar diet-orders-action-bar">
        <button
          type="button"
          className="diet-orders-action-cancel"
          onClick={onClickCancel}
          disabled={cancelling}
          aria-label="이 주문을 취소"
        >
          {cancelling ? (
            <>
              <Loader2 size={16} strokeWidth={1.7} className="diet-admin-action-spin" />
              취소 중…
            </>
          ) : (
            <>
              <X size={16} strokeWidth={1.7} />
              취소하기
            </>
          )}
        </button>
        <p className="diet-admin-action-hint">
          접수 단계에서만 취소할 수 있어요. 한 번 취소하면 같은 주문은 되돌릴 수 없어요.
        </p>
      </div>
    );
  }

  if (status === "processing") {
    return (
      <div className="diet-admin-action-bar diet-orders-action-bar is-final">
        <p className="diet-admin-action-final">
          인쇄 준비 중이라 취소할 수 없어요.
        </p>
      </div>
    );
  }

  // completed / cancelled — 재주문 진입로
  return (
    <div className="diet-admin-action-bar">
      <button
        type="button"
        className="diet-admin-action-primary"
        onClick={onClickReorder}
        aria-label="같은 책으로 다시 주문"
      >
        <BookOpen size={16} strokeWidth={1.7} />
        같은 책으로 다시 주문
      </button>
      <p className="diet-admin-action-hint">
        같은 구간으로 책 미리보기를 열어 새 주문을 만들 수 있어요.
      </p>
    </div>
  );
}
