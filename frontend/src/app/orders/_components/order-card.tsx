// 08-orders-user §5.3 — 주문 행 1개 (v0.2.5: 카드 그리드 → 가로 리스트로 변경).
// 사용자 의도: 쇼핑몰 주문서 톤. 표지 미노출, 행 전체 클릭(stretched-link),
// hover 시 좌측 4px 강조 바 + 옅은 배경.
//
// 파일명·export명은 기존(`order-card.tsx`/`OrderCard`)을 유지 — 호출부(orders-grid)
// 변경 범위를 최소화. 의미상 "행"이지만 도메인 표현 "주문 카드 1장"의 연장으로 봐도 무리 없음.

import Link from "next/link";
import type { OrderListItem } from "@/lib/types/order";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { formatPeriod } from "@/lib/format";

interface Props {
  order: OrderListItem;
}

// 기간(일) — endDate - startDate + 1
function totalDaysOf(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

// "2026.4.25 접수" — KST 표시. SSR/CSR hydration 결과 동일 보장 위해 timeZone 명시.
const ORDER_ROW_DATE_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function formatReceivedShort(iso: string): string {
  const parts = ORDER_ROW_DATE_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")} 접수`;
}

export function OrderCard({ order }: Props) {
  const total = totalDaysOf(order.rangeStart, order.rangeEnd);

  return (
    <article className="diet-orders-row">
      {/* 행 본체 = stretched-link. article 첫 자식이라 키보드 Tab 1순위. */}
      <Link
        href={`/orders/${order.id}`}
        className="diet-orders-row-link"
        aria-label={`${order.projectName} 주문 상세`}
      >
        <span className="sr-only">{order.projectName} 주문 상세</span>
      </Link>

      <div className="diet-orders-row-line is-primary">
        <h3 className="diet-orders-row-name">{order.projectName}</h3>
        <OrderStatusBadge status={order.status} />
      </div>
      <div className="diet-orders-row-line is-secondary">
        <span className="diet-orders-row-period tabular-nums">
          {formatPeriod(order.rangeStart, order.rangeEnd)} · {total}일 · {order.quantity}권
        </span>
        <span className="diet-orders-row-received tabular-nums">
          {formatReceivedShort(order.createdAt)}
        </span>
      </div>
    </article>
  );
}
