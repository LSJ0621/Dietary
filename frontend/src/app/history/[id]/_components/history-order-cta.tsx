// 03-history 상세 — 종료 프로젝트를 다시 한 권으로 주문하는 진입점.
// OrderConfirmDialog를 재사용 (수량 stepper 포함). 같은 다이얼로그를 book-preview·history 양쪽이 공유.
// Client인 이유: 다이얼로그 open 상태와 트리거 클릭 핸들러가 필요.

"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { OrderConfirmDialog } from "@/app/book-preview/_components/order-confirm-dialog";
import type { OrderPreview } from "@/lib/types/book-preview";

interface Props {
  preview: OrderPreview;
}

export function HistoryOrderCta({ preview }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="diet-history-order-cta"
        onClick={() => setOpen(true)}
      >
        <BookOpen size={16} strokeWidth={1.7} />이 책 주문하기
      </button>
      <OrderConfirmDialog
        open={open}
        onOpenChange={setOpen}
        preview={preview}
      />
    </>
  );
}
