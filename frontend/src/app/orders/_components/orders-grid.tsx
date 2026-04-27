// 08-orders-user §5.3 — 주문 카드 그리드.
// 09-admin 테이블과 다른 점: 사용자 시점 친화적인 카드 (책 표지 미니 + 메타 + 상태 칩).
// 각 카드는 stretched-link 패턴으로 카드 전체가 클릭 영역.

import type { OrderListItem } from "@/lib/types/order";
import { OrderCard } from "./order-card";

interface Props {
  items: OrderListItem[];
}

export function OrdersGrid({ items }: Props) {
  return (
    <ul className="diet-orders-grid" aria-label="주문 목록">
      {items.map((order, idx) => (
        <li key={order.id} className="diet-orders-grid-item">
          {/* 첫 줄(데스크탑 4장) above-the-fold 카드는 LCP priority */}
          <OrderCard order={order} priority={idx < 4} />
        </li>
      ))}
    </ul>
  );
}
