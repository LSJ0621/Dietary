// 08-orders-user §5.5 — 사용자 시점 상세 메타·표지.
// "← 주문 목록으로" + 책 표지(4:5) + 책 제목 + 기간 + 상태 칩 + 접수 시각 + "이 책 펼쳐 보기" 보조 링크.
//
// admin-order-meta와 다른 점:
//   - 풀 ID를 노출하지 않음 (사용자는 주문 ID에 관심 없음)
//   - "사용자 시점으로 보기" 같은 admin 보조 링크 X
//   - 대신 "이 책 펼쳐 보기 →" /book-preview prefill 링크가 들어감 (§5.5)
//
// 03-history §2 — `/history/{id}` 회상 화면도 본 컴포넌트를 재사용한다.
// 그래서 props를 OrderDetail 통째가 아니라 코어 필드만 풀어서 받는다 —
// 주문 상세는 status·createdAt 노출, history는 둘 다 미노출.
// 백 링크 텍스트도 호출자가 정한다.

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import type { SnapshotCover } from "@/lib/types/book-preview";
import type { OrderStatus } from "@/lib/types/order";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { imageUrl } from "@/lib/imageUrl";

interface Props {
  cover: SnapshotCover;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  // 옵셔널 — history에선 미전달해 뱃지·접수일 줄을 숨긴다.
  status?: OrderStatus;
  createdAt?: string;
  // 주문 권수 — /orders/[id]에서만 전달. /history/[id](프로젝트 회상)에서는 미전달.
  quantity?: number;
  // 백 링크 — 미전달 시 주문 상세 기본값 유지(/orders).
  backHref?: string;
  backLabel?: string;
  // 백 링크 행의 **오른쪽 끝**에 붙는 보조 액션. /history 회상 화면이 "이 책 주문하기" CTA를 여기 둔다.
  headerAction?: ReactNode;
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

export function OrderDetailMeta({
  cover,
  projectId,
  rangeStart,
  rangeEnd,
  status,
  createdAt,
  quantity,
  backHref = "/orders",
  backLabel = "주문 내역으로",
  headerAction,
}: Props) {
  // 02-project A4 회귀 방지 패턴 — null이면 placeholder 분기, 좁힘 변수.
  const coverSrc = imageUrl(cover.coverSourcePath);

  // "이 책 펼쳐 보기" 링크 URL — 구간을 그대로 prefill해 04-book 미리보기로 이동.
  const previewParams = new URLSearchParams({
    projectId,
    rangeStart,
    rangeEnd,
  });
  const previewHref = `/book-preview?${previewParams.toString()}`;

  return (
    <header className="diet-admin-detail-header">
      <div className="diet-admin-detail-back-row">
        <Link href={backHref} className="diet-admin-back-link">
          <ArrowLeft size={14} strokeWidth={1.7} />
          {backLabel}
        </Link>
        {headerAction && (
          <div className="diet-admin-detail-back-row-action">{headerAction}</div>
        )}
      </div>

      <div className="diet-admin-detail-meta">
        <div className="diet-admin-detail-cover">
          {coverSrc ? (
            <Image
              src={coverSrc}
              alt={`${cover.title} 표지`}
              width={200}
              height={250}
              className="diet-admin-detail-cover-img"
              sizes="(max-width: 767px) 40vw, 200px"
              priority
            />
          ) : (
            <div className="diet-admin-detail-cover-placeholder" aria-hidden="true">
              <BookOpen size={28} strokeWidth={1.5} />
              <small>{cover.title}</small>
            </div>
          )}
        </div>

        <div className="diet-admin-detail-meta-text">
          {status && (
            <div className="diet-admin-detail-id-row">
              <OrderStatusBadge status={status} />
            </div>
          )}
          <h2 className="diet-admin-detail-title">{cover.title}</h2>
          <p className="diet-admin-detail-period tabular-nums">
            {cover.period}
          </p>
          {quantity !== undefined && (
            <p className="diet-admin-detail-quantity tabular-nums">
              {quantity}권
            </p>
          )}
          {createdAt && (
            <p className="diet-admin-detail-received">
              {formatReceivedAt(createdAt)}
            </p>
          )}
          <Link href={previewHref} className="diet-admin-user-view-link">
            이 책 펼쳐 보기
            <ArrowRight size={13} strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </header>
  );
}
