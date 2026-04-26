// 04-book-preview 주문 확정 다이얼로그/시트 (§5.6).
// ≥768px Dialog · <768px Sheet(side="bottom") — 같은 본문을 폭에 따라 갈아끼움.

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, X } from "lucide-react";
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

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview: OrderPreview;
}

export function OrderConfirmDialog({ open, onOpenChange, preview }: Props) {
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 닫힐 때마다 로컬 상태 리셋 — 다음 오픈에서 잔존 에러 방지
  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setErrorMessage(null);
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
      });
      // 다이얼로그 닫고 주문 상세 stub으로 이동. /orders/[id] 페이지가 SiteHeader/Sidebar 셸을 그대로 사용.
      onOpenChange(false);
      router.push(`/orders/${order.id}`);
    } catch {
      setErrorMessage(
        "주문을 접수하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const body = (
    <div className="diet-book-confirm-body">
      <p className="diet-book-confirm-name">{preview.projectName}</p>
      <p className="diet-book-confirm-period">
        {preview.cover.period} · {preview.dailyPages.length}일
      </p>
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
