"use client";

// 05-entry §5.4 — 삭제 확인 다이얼로그.
// 02-project DeleteConfirmDialog와 같은 톤·구조 (회복 불가 카피).
// onConfirm 후 닫고 호출자가 라우팅 책임.

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatMonthDayWithDow } from "@/lib/format";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  onConfirm: () => Promise<void> | void;
}

export function EntryDeleteDialog({
  open,
  onOpenChange,
  date,
  onConfirm,
}: Props) {
  const [pending, setPending] = useState(false);

  const handleConfirm = async () => {
    setPending(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>이 날의 기록을 지울까요?</DialogTitle>
          <DialogDescription>
            <strong>{formatMonthDayWithDow(date)}</strong>의 끼니·회고·체중
            기록이 모두 사라져요. 한 번 지우면 되돌릴 수 없어요.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={pending}
          >
            {pending ? "지우는 중..." : "삭제"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
