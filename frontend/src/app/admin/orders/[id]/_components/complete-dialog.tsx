"use client";

// 09-admin §5.6 — "완료 처리" 확인 다이얼로그.
// 카피 명세 §5.6: "이 주문을 완료 처리합니다. 인쇄가 끝났는지 확인했나요?"

import { Check, Loader2 } from "lucide-react";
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

export function CompleteDialog({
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
          <DialogTitle>이 주문을 완료 처리할까요?</DialogTitle>
          <DialogDescription>
            <strong>{bookTitle}</strong>의 인쇄·발송이 끝났는지 확인했나요? 완료
            상태로 바꾸면 더 이상 어떤 상태로도 되돌릴 수 없어요.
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
                처리 중…
              </>
            ) : (
              <>
                <Check size={14} strokeWidth={1.7} />
                완료 처리
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
