"use client";

// 09-admin §5.10 — 부분 실패 안전망 다이얼로그.
// start-processing은 200, export는 실패한 경우 노출.
// 카피 명세 §5.10: "상태는 처리 중으로 바뀌었지만 ZIP을 만드는 데 실패했어요. ZIP만 다시 받으시겠어요?"
// status 롤백 X — 처리 시작은 의미상 진행됨.

import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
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
  onRetry: () => void;
  pending: boolean;
}

export function ExportRetryDialog({
  open,
  onOpenChange,
  onRetry,
  pending,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="diet-admin-retry-title">
            <AlertTriangle size={16} strokeWidth={1.8} />
            ZIP을 만드는 데 실패했어요
          </DialogTitle>
          <DialogDescription>
            상태는 <strong>처리 중</strong>으로 바뀌었지만 ZIP 파일은 받지
            못했어요. ZIP만 다시 받으시겠어요?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            나중에
          </Button>
          <Button type="button" onClick={onRetry} disabled={pending}>
            {pending ? (
              <>
                <Loader2 size={14} strokeWidth={1.7} className="diet-admin-action-spin" />
                다시 받는 중…
              </>
            ) : (
              <>
                <RefreshCw size={14} strokeWidth={1.7} />
                ZIP만 다시 받기
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
