"use client";

// 08-orders-user §5 — 사용자 시점 상세 통합 셸.
// 책임:
//   ① 메타·표지 + 진행 timeline + 액션 바 + 요약을 한 트리에 조립
//   ② 취소 시퀀스 (다이얼로그 → cancelOrder → /orders 토스트)
//   ③ 재주문 라우팅 (completed/cancelled에서 /book-preview prefill)
//
// useState 외 상태 관리는 도입 X (frontend.md §4.3).

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrderDetail } from "@/lib/types/order";
import { BusinessError } from "@/lib/api/client";
import { cancelOrder } from "@/lib/api/orders";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { OrderDetailMeta } from "./order-detail-meta";
import { OrderDetailSummary } from "./order-detail-summary";
import { OrderDetailActionBar } from "./order-detail-action-bar";
import { CancelDialog } from "./cancel-dialog";

interface Props {
  order: OrderDetail;
}

export function OrderDetailShell({ order }: Props) {
  const router = useRouter();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // ── 취소 시퀀스 ──
  const handleCancel = useCallback(async () => {
    if (cancelling) return;
    setCancelOpen(false);
    setCancelling(true);
    try {
      await cancelOrder(order.id);
      toast.success("주문이 취소됐어요.");
      // 명세 §2 이탈 — 취소 성공 후 /orders 목록으로 이동.
      router.push("/orders");
    } catch (err) {
      if (
        err instanceof BusinessError &&
        err.code === "INVALID_STATUS_TRANSITION"
      ) {
        // 명세 §3.2 CancelInvalid — 토스트 + 상세 새로고침.
        toast.warning("이미 처리가 시작돼서 취소할 수 없어요.");
        router.refresh();
      } else {
        toast.error("주문을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setCancelling(false);
    }
  }, [cancelling, order.id, router]);

  // ── 재주문 라우팅 (completed/cancelled에서) ──
  // /book-preview에 projectId·rangeStart·rangeEnd를 prefill로 넘김 — 04-book이 같은 구간으로 진입.
  const handleReorder = useCallback(() => {
    const params = new URLSearchParams({
      projectId: order.projectId,
      rangeStart: order.rangeStart,
      rangeEnd: order.rangeEnd,
    });
    router.push(`/book-preview?${params.toString()}`);
  }, [order.projectId, order.rangeStart, order.rangeEnd, router]);

  return (
    <section className="diet-admin-detail">
      <OrderDetailMeta
        cover={order.cover}
        projectId={order.projectId}
        rangeStart={order.rangeStart}
        rangeEnd={order.rangeEnd}
        status={order.status}
        createdAt={order.createdAt}
        quantity={order.quantity}
      />

      <div className="diet-admin-detail-grid">
        <div className="diet-admin-detail-col">
          <OrderTimeline
            status={order.status}
            createdAt={order.createdAt}
            processingAt={order.processingAt}
            completedAt={order.completedAt}
            cancelledAt={order.cancelledAt}
            // 사용자 시점만 취소 박스에 보조 카피 노출(08 §5.6).
            showCancelledHint
          />
          <OrderDetailActionBar
            status={order.status}
            cancelling={cancelling}
            onClickCancel={() => setCancelOpen(true)}
            onClickReorder={handleReorder}
          />
        </div>
        <div className="diet-admin-detail-col">
          <OrderDetailSummary cover={order.cover} summary={order.summary} />
        </div>
      </div>

      <CancelDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        bookTitle={order.cover.title}
        onConfirm={handleCancel}
        pending={cancelling}
      />
    </section>
  );
}
