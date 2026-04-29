// 08-orders-user §5.5 — 사용자 시점 상세 메타·표지.
// "← 주문 목록으로" + 책 표지(4:5) + 책 제목 + 기간 + 상태 칩 + 접수 시각 + "이 책 펼쳐 보기" 보조 링크.
//
// admin-order-meta와 다른 점:
//   - 풀 ID를 노출하지 않음 (사용자는 주문 ID에 관심 없음)
//   - "사용자 시점으로 보기" 같은 admin 보조 링크 X
//   - 대신 "이 책 펼쳐 보기 →" /book-preview prefill 링크가 들어감 (§5.5)

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import type { OrderDetail } from "@/lib/types/order";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { imageUrl } from "@/lib/imageUrl";

interface Props {
  order: OrderDetail;
}

// "4월 25일 17:33 접수" — KST 표시 (BE-AD7 정정).
// `timeZone: 'Asia/Seoul'` 명시로 SSR/CSR hydration 결과 동일 보장.
const ORDER_DETAIL_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatReceivedAt(iso: string): string {
  const parts = ORDER_DETAIL_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")}월 ${get("day")}일 ${get("hour")}:${get("minute")} 접수`;
}

export function OrderDetailMeta({ order }: Props) {
  // 02-project A4 회귀 방지 패턴 — null이면 placeholder 분기, 좁힘 변수.
  const cover = imageUrl(order.cover.coverSourcePath);

  // "이 책 펼쳐 보기" 링크 URL — snapshot 구간을 그대로 prefill해 04-book 미리보기로 이동.
  const previewParams = new URLSearchParams({
    projectId: order.projectId,
    rangeStart: order.rangeStart,
    rangeEnd: order.rangeEnd,
  });
  const previewHref = `/book-preview?${previewParams.toString()}`;

  return (
    <header className="diet-admin-detail-header">
      <Link href="/orders" className="diet-admin-back-link">
        <ArrowLeft size={14} strokeWidth={1.7} />
        주문 목록으로
      </Link>

      <div className="diet-admin-detail-meta">
        <div className="diet-admin-detail-cover">
          {cover ? (
            <Image
              src={cover}
              alt={`${order.cover.title} 표지`}
              width={200}
              height={250}
              className="diet-admin-detail-cover-img"
              sizes="(max-width: 767px) 40vw, 200px"
              priority
            />
          ) : (
            <div className="diet-admin-detail-cover-placeholder" aria-hidden="true">
              <BookOpen size={28} strokeWidth={1.5} />
              <small>{order.cover.title}</small>
            </div>
          )}
        </div>

        <div className="diet-admin-detail-meta-text">
          <div className="diet-admin-detail-id-row">
            <OrderStatusBadge status={order.status} />
          </div>
          <h2 className="diet-admin-detail-title">{order.cover.title}</h2>
          <p className="diet-admin-detail-period tabular-nums">
            {order.cover.period}
          </p>
          <p className="diet-admin-detail-received">
            {formatReceivedAt(order.createdAt)}
          </p>
          <Link href={previewHref} className="diet-admin-user-view-link">
            이 책 펼쳐 보기
            <ArrowRight size={13} strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </header>
  );
}
