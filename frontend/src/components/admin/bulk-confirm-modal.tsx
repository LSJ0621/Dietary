"use client";

// 09-admin §5.17 — 일괄 처리 확인 모달.
// 두 진입점(대시보드 패널 + /admin/orders 선택 모드)에서 공유.
//
// 진행 시퀀스:
//  1) [📦 책 만들기 시작] → exportBatchZip(ids) 호출 (POST → ZIP Blob)
//  2) Blob을 triggerBlobDownload로 브라우저 다운로드 트리거
//  3) fetch 성공 후에만 startProcessingBatch(ids) 호출
//  4) failed.length === 0 → 토스트 + 닫기 + 선택 모드 종료 + router.refresh
//  5) failed.length > 0 → BulkResultModal 분기 표시

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Package, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { startProcessingBatch } from "@/lib/api/admin";
import { exportBatchZip, triggerBlobDownload } from "@/lib/api/export";
import { BusinessError } from "@/lib/api/client";
import type {
  AdminOrderListItem,
  BatchStartProcessingResponse,
} from "@/lib/types/admin";
import { BulkResultModal } from "./bulk-result-modal";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // 미리보기 항목 — 모달에서 리스트로 표시
  items: AdminOrderListItem[];
  // 실제 처리 대상 ID — items와 다를 수 있음(items가 미리보기 일부일 때)
  ids: string[];
  // 성공 시 호출 — 선택 모드 종료/체크 비우기 등 부모 후처리
  onSuccess?: () => void;
}

function shortId(id: string): string {
  return id.length <= 6 ? id : `…${id.slice(-6)}`;
}

export function BulkConfirmModal({
  open,
  onOpenChange,
  items,
  ids,
  onSuccess,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // 결과 모달 — failed.length > 0일 때 표시
  const [result, setResult] = useState<BatchStartProcessingResponse | null>(null);

  const closeResult = () => {
    setResult(null);
    onSuccess?.();
    router.refresh();
  };

  const handleConfirm = async () => {
    if (ids.length === 0 || busy) return;
    setBusy(true);
    try {
      // 1) ZIP 다운로드 — 부분 성공 정책: 응답에 success/failed 메타가 헤더로 분리됨.
      //    export 단계 실패는 그 자리에서 DB에 박제(서버) + 결과 모달에 노출(클라).
      const { blob, filename, result: exportResult } =
        await exportBatchZip(ids);

      // 빈 ZIP(모두 실패)은 다운로드 트리거 안 함 — 사용자에게 빈 파일 떨궈주는 사고 방지.
      if (exportResult.success.length > 0) {
        triggerBlobDownload(blob, filename);
      }

      // 2) export 성공 건만 다음 단계(상태 전이)로 진입.
      const processingResult =
        exportResult.success.length > 0
          ? await startProcessingBatch(exportResult.success)
          : { success: [], failed: [] };

      onOpenChange(false);

      // export 실패 + processing 실패를 한 풀로 합쳐서 결과 모달에 전달.
      // BatchExportFailure ↔ BatchStartProcessingFailure 모양이 동일(id/errorCode/message)
      // 이라 캐스트 없이 합칠 수 있음.
      const combinedFailed = [
        ...exportResult.failed,
        ...processingResult.failed,
      ];

      if (combinedFailed.length === 0) {
        toast.success(
          `${processingResult.success.length}건이 처리 중으로 바뀌었어요.`,
        );
        onSuccess?.();
        router.refresh();
      } else {
        setResult({
          success: processingResult.success,
          failed: combinedFailed,
        });
      }
    } catch (err) {
      // exportBatchZip 자체가 throw한 경우(검증 실패 등) — 상태 전이는 호출 X
      const code = err instanceof BusinessError ? err.code : null;
      if (code === "VALIDATION_FAILED") {
        toast.error("선택한 주문이 너무 많거나 비어 있어요.");
      } else {
        toast.error("ZIP 만들기에 실패했어요. 잠시 후 다시 시도해주세요.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    if (busy) return;
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="diet-bulk-modal">
          <DialogHeader>
            <DialogTitle>{ids.length}건을 한 권의 책으로 만드시겠어요?</DialogTitle>
            <DialogDescription>
              선택한 주문을 한 ZIP 파일로 받고, 다운로드가 끝나면 그대로 처리 중으로 바뀝니다.
            </DialogDescription>
          </DialogHeader>

          {items.length > 0 && (
            <div className="diet-bulk-modal-list" role="list" aria-label="처리 대상 주문 목록">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="diet-bulk-modal-list-item"
                  role="listitem"
                >
                  주문 #{shortId(item.id)} — {item.projectName}
                </div>
              ))}
            </div>
          )}

          <div className="diet-bulk-modal-warn" role="note">
            ⚠ 이 작업은 되돌릴 수 없어요. ZIP 다운로드가 끝나면 {ids.length}건의 상태가 처리 중으로 바뀝니다.
          </div>

          <div className="diet-bulk-modal-actions">
            <button
              type="button"
              className="diet-admin-bulk-btn"
              onClick={handleCancel}
              disabled={busy}
            >
              취소
            </button>
            <button
              type="button"
              className="diet-admin-bulk-btn is-primary"
              onClick={handleConfirm}
              disabled={busy || ids.length === 0}
            >
              {busy ? (
                <>
                  <Loader2 size={14} strokeWidth={1.7} className="animate-spin" />
                  처리 중…
                </>
              ) : (
                <>
                  <Package size={14} strokeWidth={1.7} />책 만들기 시작
                </>
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <BulkResultModal
        result={result}
        items={items}
        onClose={closeResult}
      />
    </>
  );
}
