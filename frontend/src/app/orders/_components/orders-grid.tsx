// 08-orders-user §5.3 — 주문 행 리스트 (v0.2.5: 카드 그리드 → 가로 리스트).
// 09-admin 테이블과 다른 점: 사용자 시점 친화적인 단순 행 — 책 제목·기간·상태·접수일.
// 행 전체가 클릭 영역(stretched-link).

import type { OrderListItem } from "@/lib/types/order";
import { OrderCard } from "./order-card";

interface Props {
  items: OrderListItem[];
}

export function OrdersGrid({ items }: Props) {
  return (
    <ul className="diet-orders-list" aria-label="주문 내역">
      {items.map((order) => (
        <li key={order.id} className="diet-orders-list-item">
          <OrderCard order={order} />
        </li>
      ))}
    </ul>
  );
}
