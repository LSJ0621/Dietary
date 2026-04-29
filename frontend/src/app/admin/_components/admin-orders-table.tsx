"use client";

// 09-admin §5.2 — 주문 테이블 (시맨틱 <table>).
// 5컬럼: ID / 프로젝트명 / 기간 / 상태 / 생성일.
//
// 행 전체 클릭 — 1라운드 리뷰 A1: stretched-link(absolute inset:0)는 <table> 안에서
// 가장 가까운 positioned ancestor가 <td>가 되어 행 전체를 덮지 못한다(브라우저별 편차도 큼).
// 시맨틱 정공법으로 <tr>에 onClick + onKeyDown(Enter/Space) + role="link" + tabIndex=0를 부여해
// 키보드/마우스 모두 행 단위로 활성화되도록 한다. 첫 셀의 <Link>는 풀 ID 호버용 inline link로 유지하되
// tabIndex=-1로 Tab 순서에서 빼고(중복 진입 방지), 클릭 이벤트는 row까지 버블링해 한 번만 라우팅.
//
// 768~1023px: ID·생성일 컬럼 숨김(§8). 1024+에서만 5컬럼 풀.
// <768: 사실상 비주류이지만 동작 보장. 가로 스크롤로 잘리지 않게 폭 축소.

import { useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { AdminOrderListItem } from "@/lib/types/admin";
import { formatPeriod } from "@/lib/format";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";

interface Props {
  items: AdminOrderListItem[];
}

// "...001abc" 형태로 마지막 6자리만 — 풀 ID는 hover tooltip.
function shortId(id: string): string {
  if (id.length <= 6) return id;
  return `…${id.slice(-6)}`;
}

// "2026.04.25 17:33" — KST 단일 포맷 (BE-AD7 정정: 백엔드 UTC ISO를 KST로 표시).
// `timeZone: 'Asia/Seoul'` 명시로 SSR/CSR hydration 결과 동일 보장.
const ADMIN_CREATED_AT_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatCreatedAt(iso: string): string {
  const parts = ADMIN_CREATED_AT_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")} ${get("hour")}:${get("minute")}`;
}

// 기간 일수 (rangeStart~rangeEnd 포함)
function totalDays(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function AdminOrdersTable({ items }: Props) {
  const router = useRouter();

  // 행 클릭/키보드 활성화 — 한 곳에서 라우팅. e.target이 inner <a>여도 같은 경로라
  // 중복 push가 일어나지 않도록 Link쪽에서 stopPropagation은 하지 않는다(같은 결과면 무해).
  const goTo = useCallback(
    (id: string) => {
      router.push(`/admin/orders/${id}`);
    },
    [router],
  );

  return (
    <TooltipProvider delay={150}>
      <div className="diet-admin-table-wrap">
        <Table className="diet-admin-table">
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="diet-admin-th-id">ID</TableHead>
              <TableHead scope="col" className="diet-admin-th-name">프로젝트명</TableHead>
              <TableHead scope="col" className="diet-admin-th-range">기간</TableHead>
              <TableHead scope="col" className="diet-admin-th-status">상태</TableHead>
              <TableHead scope="col" className="diet-admin-th-created">생성일</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((order) => (
              <TableRow
                key={order.id}
                className="diet-admin-row"
                role="link"
                tabIndex={0}
                aria-label={`주문 ${order.id} 상세`}
                onClick={() => goTo(order.id)}
                onKeyDown={(e) => {
                  // Enter는 즉시 활성화. Space는 기본 스크롤을 막고 활성화(role="link" 관용).
                  if (e.key === "Enter") {
                    e.preventDefault();
                    goTo(order.id);
                  } else if (e.key === " ") {
                    e.preventDefault();
                    goTo(order.id);
                  }
                }}
              >
                {/* ID 셀 — 풀 ID는 Tooltip(B3). Link는 시맨틱 보강용으로 두되 Tab 순서에서 제외. */}
                <TableCell className="diet-admin-td-id">
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="diet-admin-row-link"
                          tabIndex={-1}
                          aria-hidden="true"
                        >
                          {shortId(order.id)}
                        </Link>
                      }
                    />
                    <TooltipContent>{order.id}</TooltipContent>
                  </Tooltip>
                </TableCell>
                <TableCell className="diet-admin-td-name">{order.projectName}</TableCell>
                <TableCell className="diet-admin-td-range tabular-nums">
                  {formatPeriod(order.rangeStart, order.rangeEnd)} ·{" "}
                  {totalDays(order.rangeStart, order.rangeEnd)}일
                </TableCell>
                <TableCell className="diet-admin-td-status">
                  <OrderStatusBadge status={order.status} />
                </TableCell>
                <TableCell className="diet-admin-td-created tabular-nums">
                  {formatCreatedAt(order.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </TooltipProvider>
  );
}
