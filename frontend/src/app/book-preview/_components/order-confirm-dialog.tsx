// 04-book-preview 주문 확정 다이얼로그/시트 (§5.6).
// ≥768px Dialog · <768px Sheet(side="bottom") — 같은 본문을 폭에 따라 갈아끼움.

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Minus, Plus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import type { OrderPreview } from "@/lib/types/book-preview";
import { createOrder } from "@/lib/api/book-preview";
import { BusinessError } from "@/lib/api/client";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview: OrderPreview;
}

// 백엔드 ErrorCode → 사용자 메시지. 도메인 분기는 여기 단일 진실로.
function toCreateOrderMessage(e: unknown): string {
  if (e instanceof BusinessError) {
    switch (e.code) {
      case "UNFINISHED_ORDER_EXISTS":
        return "이미 진행 중인 주문이 있어요. 주문 내역에서 확인하거나 취소한 뒤 다시 시도해 주세요.";
      case "EMPTY_ORDER_RANGE":
        return "선택한 구간에 일일 기록이 없어 책으로 만들 수 없어요.";
      case "RANGE_OUT_OF_PROJECT":
        return "선택한 기간이 책의 기간을 벗어나요.";
      case "INVALID_RANGE":
        return "끝나는 날짜가 시작 날짜보다 빠르면 안 돼요.";
      case "PROJECT_NOT_FOUND":
        return "책을 찾을 수 없어요.";
    }
  }
  return "주문을 접수하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export function OrderConfirmDialog({ open, onOpenChange, preview }: Props) {
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // 주문 권수 — 1 이상. 상한 없음(자유 입력). 기본 1권.
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 닫힐 때마다 로컬 상태 리셋 — 다음 오픈에서 잔존 에러·이전 권수 방지
  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setErrorMessage(null);
      setQuantity(1);
    }
  }, [open]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const order = await createOrder({
        projectId: preview.projectId,
        rangeStart: preview.rangeStart,
        rangeEnd: preview.rangeEnd,
        quantity,
      });
      // 다이얼로그 닫고 주문 상세 stub으로 이동. /orders/[id] 페이지가 SiteHeader/Sidebar 셸을 그대로 사용.
      onOpenChange(false);
      router.push(`/orders/${order.id}`);
    } catch (e) {
      // 백엔드 ErrorCode → 사용자 친화 메시지 매핑.
      // UNFINISHED_ORDER_EXISTS(409, FR-L2-O04)가 가장 흔함 — 같은 프로젝트에 이미 미처리 주문 존재.
      setErrorMessage(toCreateOrderMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  // 직접 타이핑 시 — 정수만, 1 미만/NaN은 1로 정규화. 상한 없음.
  const handleQuantityInput = (raw: string) => {
    const n = Number.parseInt(raw, 10);
    if (Number.isNaN(n) || n < 1) {
      setQuantity(1);
      return;
    }
    setQuantity(n);
  };

  const body = (
    <div className="diet-book-confirm-body">
      <p className="diet-book-confirm-name">{preview.projectName}</p>
      <p className="diet-book-confirm-period">
        {preview.cover.period} · {preview.dailyPages.length}일
      </p>
      <div className="diet-book-confirm-quantity">
        <span className="diet-book-confirm-quantity-label">수량</span>
        <div className="diet-book-confirm-quantity-stepper" role="group" aria-label="주문 권수">
          <button
            type="button"
            className="diet-book-confirm-quantity-btn"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={submitting || quantity <= 1}
            aria-label="권수 줄이기"
          >
            <Minus size={14} strokeWidth={1.8} />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={quantity}
            onChange={(e) => handleQuantityInput(e.target.value)}
            disabled={submitting}
            className="diet-book-confirm-quantity-input tabular-nums"
            aria-label="권수 입력"
          />
          <button
            type="button"
            className="diet-book-confirm-quantity-btn"
            onClick={() => setQuantity((q) => q + 1)}
            disabled={submitting}
            aria-label="권수 늘리기"
          >
            <Plus size={14} strokeWidth={1.8} />
          </button>
          <span className="diet-book-confirm-quantity-suffix">권</span>
        </div>
      </div>
      <p className="diet-book-confirm-policy">
        한 번 주문하면 이 시점의 내용이 그대로 책에 담겨요. 이후 기록을
        수정해도 이 주문엔 영향이 없습니다.
      </p>
      {errorMessage && (
        <p className="diet-book-confirm-error" role="alert">
          {errorMessage}
        </p>
      )}
      <div className="diet-book-confirm-actions">
        <button
          type="button"
          className="diet-book-confirm-cancel"
          onClick={() => onOpenChange(false)}
          disabled={submitting}
        >
          취소
        </button>
        <button
          type="button"
          className="diet-book-confirm-submit"
          onClick={handleSubmit}
          disabled={submitting}
        >
          <BookOpen size={14} strokeWidth={1.8} />
          {submitting ? "접수 중..." : "주문하기"}
        </button>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="diet-book-confirm-sheet"
          showCloseButton={false}
        >
          <SheetTitle className="diet-book-confirm-title">
            이 책으로 주문할까요?
          </SheetTitle>
          <SheetClose
            className="diet-sheet-close"
            aria-label="닫기"
          >
            <X size={16} strokeWidth={1.7} />
            <span className="sr-only">닫기</span>
          </SheetClose>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="diet-book-confirm-dialog" showCloseButton>
        <DialogTitle className="diet-book-confirm-title">
          이 책으로 주문할까요?
        </DialogTitle>
        {body}
      </DialogContent>
    </Dialog>
  );
}
