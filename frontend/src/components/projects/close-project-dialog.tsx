"use client";

// 06-projects-form §5.5 — 책 닫기(수동 종료) 확인 다이얼로그.
// 활성 1개 제약을 풀어 새 책을 시작할 수 있게 한다.
// 카피: 명세 §5.5 그대로. 기록은 보존되지만 단방향 전이임을 안내.
// 05-entry EntryDeleteDialog 톤·구조 답습 (회복 불가 X — 기록은 그대로지만 닫힘은 단방향).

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

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void> | void;
}

export function CloseProjectDialog({ open, onOpenChange, onConfirm }: Props) {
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
          <DialogTitle>이 책을 닫으시겠어요?</DialogTitle>
          <DialogDescription>
            닫은 후에도 기록은 그대로 남고 편집할 수 있어요. 다만 새 책은 따로
            시작해야 해요.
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
            onClick={handleConfirm}
            disabled={pending}
          >
            {pending ? "닫는 중..." : "책 닫기"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
