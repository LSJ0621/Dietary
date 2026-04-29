// 08-orders-user §5.3 — 주문 카드 1장.
// 03-history `CompletedProjectCard` 패턴 참고: <Link>가 stretched-link로 카드 전체 덮음.
// 본 카드는 보조 액션 없음(상세 진입만) — Link 단일 자식 트리.

import Image from "next/image";
import Link from "next/link";
import { Book } from "lucide-react";
import type { OrderListItem } from "@/lib/types/order";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

interface Props {
  order: OrderListItem;
  // 첫 줄 above-the-fold 카드는 LCP 최적화 대상.
  priority?: boolean;
}

// 기간(일) — endDate - startDate + 1
function totalDaysOf(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

// "2026.4.25 접수" — KST 표시 (BE-AD7 정정).
// `timeZone: 'Asia/Seoul'` 명시로 SSR/CSR hydration 결과 동일 보장.
const ORDER_CARD_DATE_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function formatReceivedShort(iso: string): string {
  const parts = ORDER_CARD_DATE_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")} 접수`;
}

export function OrderCard({ order, priority = false }: Props) {
  const cover = imageUrl(order.coverThumbnailPath);
  const total = totalDaysOf(order.rangeStart, order.rangeEnd);

  return (
    <article className="diet-orders-card">
      {/* 카드 본체 = stretched-link. article 첫 자식으로 두어 키보드 Tab 1순위.
          시각 위치는 CSS(position:absolute; inset:0)로 카드 전체를 덮음. */}
      <Link
        href={`/orders/${order.id}`}
        className="diet-orders-card-link"
        aria-label={`${order.projectName} 주문 상세`}
      >
        <span className="sr-only">{order.projectName} 주문 상세</span>
      </Link>

      <div className="diet-orders-card-cover">
        {cover ? (
          <Image
            src={cover}
            alt={`${order.projectName} 표지`}
            width={320}
            height={400}
            className="diet-orders-card-cover-img"
            sizes="(max-width: 480px) 90vw, (max-width: 1023px) 45vw, (max-width: 1279px) 30vw, 22vw"
            priority={priority}
          />
        ) : (
          // 00-layout §6.3 placeholder — 4:5 비율 유지
          <div className="diet-orders-card-cover-placeholder" aria-hidden="true">
            <Book size={28} strokeWidth={1.5} />
            <small>{order.projectName}</small>
          </div>
        )}
      </div>

      <div className="diet-orders-card-meta">
        <h3 className="diet-orders-card-name">{order.projectName}</h3>
        <p className="diet-orders-card-period tabular-nums">
          {formatPeriod(order.rangeStart, order.rangeEnd)} · {total}일
        </p>
        <div className="diet-orders-card-foot">
          <OrderStatusBadge status={order.status} />
          <span className="diet-orders-card-received tabular-nums">
            {formatReceivedShort(order.createdAt)}
          </span>
        </div>
      </div>
    </article>
  );
}
