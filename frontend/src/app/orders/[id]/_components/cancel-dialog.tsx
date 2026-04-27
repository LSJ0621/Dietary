"use client";

// 08-orders-user §5.9 — 취소 확인 다이얼로그.
// 명세 카피: "주문을 취소할까요? 한 번 취소하면 같은 주문은 되돌릴 수 없어요.
//             같은 책으로 새 주문은 다시 만들 수 있어요."
// §9 접근성 — 회복 불가 카피 명시.

import { Loader2, X } from "lucide-react";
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

export function CancelDialog({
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
          <DialogTitle>주문을 취소할까요?</DialogTitle>
          <DialogDescription>
            <strong>{bookTitle}</strong> 주문을 취소합니다. 한 번 취소하면 같은
            주문은 되돌릴 수 없어요. 같은 책으로 새 주문은 다시 만들 수 있어요.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            그대로 두기
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? (
              <>
                <Loader2 size={14} strokeWidth={1.7} className="diet-admin-action-spin" />
                취소 중…
              </>
            ) : (
              <>
                <X size={14} strokeWidth={1.7} />
                취소하기
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
