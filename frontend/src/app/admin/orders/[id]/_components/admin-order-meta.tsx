// 09-admin §5.4 — 상세 메타·표지.
// "← 주문 목록으로" + 책 표지(4:5) + 주문 ID(풀) + 책 제목 + 기간 + 접수 시각 + 보조 링크.
//
// "사용자 시점으로 보기 →" 보조 링크 — /orders/{id}는 현재 stub. 평가 시연 시 같은 주문이
// 사용자 화면에서 어떻게 보이는지 점프할 수 있는 배려. 08-orders-user 사이클 후 정식 동작.

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import type { AdminOrderDetail } from "@/lib/types/admin";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { imageUrl } from "@/lib/imageUrl";

interface Props {
  order: AdminOrderDetail;
}

// "4월 25일 17:33 접수" — KST 표시 (BE-AD7 정정).
// `timeZone: 'Asia/Seoul'` 명시로 SSR/CSR hydration 결과 동일 보장.
const ADMIN_META_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatReceivedAt(iso: string): string {
  const parts = ADMIN_META_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")}월 ${get("day")}일 ${get("hour")}:${get("minute")} 접수`;
}

export function AdminOrderMeta({ order }: Props) {
  // 02-project A4 회귀 방지 패턴 — null이면 placeholder 분기, 좁힘 변수.
  const cover = imageUrl(order.snapshot.cover.coverSourcePath);

  return (
    <header className="diet-admin-detail-header">
      <Link href="/admin/orders" className="diet-admin-back-link">
        <ArrowLeft size={14} strokeWidth={1.7} />
        주문 목록으로
      </Link>

      <div className="diet-admin-detail-meta">
        <div className="diet-admin-detail-cover">
          {cover ? (
            <Image
              src={cover}
              alt={`${order.snapshot.cover.title} 표지`}
              width={200}
              height={250}
              className="diet-admin-detail-cover-img"
              sizes="(max-width: 767px) 40vw, 200px"
              priority
            />
          ) : (
            <div className="diet-admin-detail-cover-placeholder" aria-hidden="true">
              <BookOpen size={28} strokeWidth={1.5} />
              <small>{order.snapshot.cover.title}</small>
            </div>
          )}
        </div>

        <div className="diet-admin-detail-meta-text">
          <div className="diet-admin-detail-id-row">
            {/* 풀 ID 노출 — 운영자 시점이라 마지막 6자리 단축 X */}
            <p className="diet-admin-detail-id" aria-label="주문 ID">
              주문 #{order.id}
            </p>
            <OrderStatusBadge status={order.status} />
          </div>
          <h2 className="diet-admin-detail-title">{order.snapshot.cover.title}</h2>
          <p className="diet-admin-detail-period tabular-nums">
            {order.snapshot.cover.period}
          </p>
          <p className="diet-admin-detail-quantity tabular-nums">
            {order.quantity}권
          </p>
          <p className="diet-admin-detail-received">
            {formatReceivedAt(order.createdAt)}
          </p>
          <Link
            href={`/orders/${order.id}`}
            className="diet-admin-user-view-link"
          >
            사용자 시점으로 보기
            <ArrowRight size={13} strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </header>
  );
}
