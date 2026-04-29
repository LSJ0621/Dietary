"use client";

// 09-admin §5.17 — 일괄 처리 결과 모달 (실패 케이스).
// 성공·실패 분리 표시 + 실패 행에 [다시 처리] 단건 버튼.
// 자동 재시도 X — 운영자가 실패 사유(이미 processing·삭제됨 등)를 직접 판단 후 단건 재시도.

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { startProcessing } from "@/lib/api/admin";
import { BusinessError } from "@/lib/api/client";
import type {
  AdminOrderListItem,
  BatchStartProcessingResponse,
} from "@/lib/types/admin";

interface Props {
  // null이면 비표시
  result: BatchStartProcessingResponse | null;
  // 미리보기 항목 — 결과 행에 프로젝트명 표시용
  items: AdminOrderListItem[];
  onClose: () => void;
}

function shortId(id: string): string {
  return id.length <= 6 ? id : `…${id.slice(-6)}`;
}

export function BulkResultModal({ result, items, onClose }: Props) {
  // 단건 재시도 후 사라진 실패 ID — 결과 모달이 새로 fetch하지 않으므로 로컬에서 가린다.
  const [retriedIds, setRetriedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!result) return null;

  const itemsById = new Map(items.map((i) => [i.id, i]));

  const handleRetry = async (id: string) => {
    setBusyId(id);
    try {
      await startProcessing(id);
      // 재시도 성공 — 그 행만 가리기
      setRetriedIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      toast.success("주문이 처리 중으로 바뀌었어요.");
    } catch (err) {
      const code = err instanceof BusinessError ? err.code : null;
      if (code === "INVALID_STATUS_TRANSITION") {
        toast.error("이미 다른 상태로 바뀐 주문이에요.");
      } else if (code === "ORDER_NOT_FOUND") {
        toast.error("주문을 찾을 수 없어요.");
      } else {
        toast.error("재시도에 실패했어요.");
      }
    } finally {
      setBusyId(null);
    }
  };

  const visibleFailed = result.failed.filter((f) => !retriedIds.has(f.id));
  const successCount = result.success.length + retriedIds.size;
  const totalCount = result.success.length + result.failed.length;

  return (
    <Dialog
      open={!!result}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="diet-bulk-modal">
        <DialogHeader>
          <DialogTitle>
            {totalCount}건 중 {successCount}건은 처리됐고, {visibleFailed.length}건은 실패했어요.
          </DialogTitle>
          <DialogDescription>
            실패한 주문은 사유를 보고 단건으로 다시 처리하거나 그냥 닫으셔도 됩니다.
          </DialogDescription>
        </DialogHeader>

        {result.success.length > 0 && (
          <section className="diet-bulk-result-section" aria-label="성공한 주문">
            <h4>성공 {result.success.length}건</h4>
            {result.success.map((s) => (
              <div key={s.id} className="diet-bulk-result-row">
                <span>주문 #{shortId(s.id)}</span>
                <span>처리 중</span>
              </div>
            ))}
          </section>
        )}

        {visibleFailed.length > 0 && (
          <section className="diet-bulk-result-section" aria-label="실패한 주문">
            <h4>실패 {visibleFailed.length}건</h4>
            {visibleFailed.map((f) => {
              const item = itemsById.get(f.id);
              return (
                <div
                  key={f.id}
                  className="diet-bulk-result-row is-failed"
                  data-testid={`bulk-failed-${f.id}`}
                >
                  <div>
                    <div>
                      주문 #{shortId(f.id)}
                      {item ? ` — ${item.projectName}` : ""}
                    </div>
                    <div className="diet-bulk-result-msg">{f.message}</div>
                  </div>
                  <button
                    type="button"
                    className="diet-bulk-result-retry"
                    onClick={() => handleRetry(f.id)}
                    disabled={busyId === f.id}
                    aria-label={`주문 ${f.id} 다시 처리`}
                  >
                    {busyId === f.id ? "처리 중…" : "다시 처리"}
                  </button>
                </div>
              );
            })}
          </section>
        )}

        <div className="diet-bulk-modal-actions">
          <button
            type="button"
            className="diet-admin-bulk-btn is-primary"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
