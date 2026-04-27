"use client";

// 09-admin §5.6 — "ZIP 내보내기 & 처리 시작" 두 단계 다이얼로그.
// 운영자 액션의 안전 장치 (§9 접근성: 사고 방지).
// 카피 명세 §5.6: "이 주문의 책을 ZIP으로 내려받고, 동시에 처리 중 상태로 바꿉니다."

import { Loader2, Package } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookTitle: string;
  onConfirm: () => void;
  pending: boolean;
}

export function StartProcessingDialog({
  open,
  onOpenChange,
  bookTitle,
  onConfirm,
  pending,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ZIP을 내려받고 처리를 시작할까요?</DialogTitle>
          <DialogDescription>
            <strong>{bookTitle}</strong>의 책을 ZIP으로 내려받고, 동시에 주문 상태가{" "}
            <strong>처리 중</strong>으로 바뀝니다. 처리 시작 이후에는 취소할 수 없어요.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            취소
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? (
              <>
                <Loader2 size={14} strokeWidth={1.7} className="diet-admin-action-spin" />
                ZIP 만들고 있어요…
              </>
            ) : (
              <>
                <Package size={14} strokeWidth={1.7} />
                내려받기 & 처리 시작
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
