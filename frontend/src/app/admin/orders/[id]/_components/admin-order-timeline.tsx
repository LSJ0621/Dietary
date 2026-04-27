// 09-admin §5.5 — 진행 상황 timeline.
// 08-orders-user 사이클에서 공통 컴포넌트 components/orders/order-timeline.tsx 로 추출.
// 본 wrapper는 AdminOrderDetail 객체를 풀어서 OrderTimeline에 전달.

import type { AdminOrderDetail } from "@/lib/types/admin";
import { OrderTimeline } from "@/components/orders/order-timeline";

interface Props {
  order: AdminOrderDetail;
}

export function AdminOrderTimeline({ order }: Props) {
  // admin은 취소 박스에 사용자 시점 보조 카피("이 시점의 책 내용은…") 노출하지 않는다 — 단순 상태 표시.
  return (
    <OrderTimeline
      status={order.status}
      createdAt={order.createdAt}
      processingAt={order.processingAt}
      completedAt={order.completedAt}
      cancelledAt={order.cancelledAt}
      showCancelledHint={false}
    />
  );
}
