"use client";

// 09-admin §5.2 / §5.16 — 주문 테이블 (시맨틱 <table>) + 선택 모드 체크박스 컬럼.
// 5컬럼: ID / 프로젝트명 / 기간 / 상태 / 생성일. 선택 모드 ON 시 첫 컬럼에 체크박스(pending 행만).
//
// 선택 모드 ON일 때 행 클릭 정책 (§5.16):
//   - pending 행: 체크박스 토글 (상세 진입 X)
//   - non-pending 행: 클릭 무시 (체크 불가)
// 선택 모드 OFF일 때:
//   - 어떤 행이든 클릭 시 상세 진입.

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
  // 선택 모드 ON/OFF — 컬럼 노출 + 행 클릭 동작 분기
  selectionMode?: boolean;
  selectedIds?: Set<string>;
  onToggle?: (id: string) => void;
}

// "...001abc" — 마지막 6자리만. 풀 ID는 hover tooltip.
function shortId(id: string): string {
  if (id.length <= 6) return id;
  return `…${id.slice(-6)}`;
}

// "2026.04.25 17:33" — KST 단일 포맷 (BE-AD7 정정).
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

function totalDays(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function AdminOrdersTable({
  items,
  selectionMode = false,
  selectedIds,
  onToggle,
}: Props) {
  const router = useRouter();

  // 선택 모드 OFF — 상세 진입.
  // 선택 모드 ON + pending — 체크 토글.
  // 선택 모드 ON + non-pending — 무시.
  const handleRowAction = useCallback(
    (id: string, status: AdminOrderListItem["status"]) => {
      if (selectionMode) {
        if (status === "pending" && onToggle) onToggle(id);
        return;
      }
      router.push(`/admin/orders/${id}`);
    },
    [selectionMode, onToggle, router],
  );

  return (
    <TooltipProvider delay={150}>
      <div className="diet-admin-table-wrap">
        <Table className="diet-admin-table">
          <TableHeader>
            <TableRow>
              {selectionMode && (
                <TableHead scope="col" className="diet-admin-th-check">
                  <span className="sr-only">선택</span>
                </TableHead>
              )}
              <TableHead scope="col" className="diet-admin-th-id">ID</TableHead>
              <TableHead scope="col" className="diet-admin-th-name">프로젝트명</TableHead>
              <TableHead scope="col" className="diet-admin-th-range">기간</TableHead>
              <TableHead scope="col" className="diet-admin-th-quantity">수량</TableHead>
              <TableHead scope="col" className="diet-admin-th-status">상태</TableHead>
              <TableHead scope="col" className="diet-admin-th-created">생성일</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((order) => {
              const isPending = order.status === "pending";
              const isSelected = selectedIds?.has(order.id) ?? false;
              const selectable = selectionMode && isPending;
              return (
                <TableRow
                  key={order.id}
                  className={`diet-admin-row${selectable ? " is-selectable" : ""}${isSelected ? " is-selected" : ""}`}
                  role={selectionMode ? undefined : "link"}
                  tabIndex={selectionMode && !selectable ? -1 : 0}
                  aria-label={
                    selectionMode
                      ? selectable
                        ? `주문 ${order.id} 선택 토글`
                        : `주문 ${order.id} (선택 불가)`
                      : `주문 ${order.id} 상세`
                  }
                  aria-selected={selectionMode ? isSelected : undefined}
                  onClick={() => handleRowAction(order.id, order.status)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleRowAction(order.id, order.status);
                    }
                  }}
                >
                  {selectionMode && (
                    <TableCell className="diet-admin-td-check">
                      {isPending ? (
                        <input
                          type="checkbox"
                          className="diet-admin-row-check"
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            onToggle?.(order.id);
                          }}
                          // 행 클릭이 같은 결과를 만드므로 onClick 버블링 방지.
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`주문 ${order.id} 선택`}
                        />
                      ) : (
                        // non-pending 행은 빈 셀(정렬 유지)
                        <span aria-hidden="true">—</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell className="diet-admin-td-id">
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          selectionMode ? (
                            <span className="diet-admin-row-link">
                              {shortId(order.id)}
                            </span>
                          ) : (
                            <Link
                              href={`/admin/orders/${order.id}`}
                              className="diet-admin-row-link"
                              tabIndex={-1}
                              aria-hidden="true"
                            >
                              {shortId(order.id)}
                            </Link>
                          )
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
                  <TableCell className="diet-admin-td-quantity tabular-nums">
                    {order.quantity}권
                  </TableCell>
                  <TableCell className="diet-admin-td-status">
                    <OrderStatusBadge status={order.status} />
                  </TableCell>
                  <TableCell className="diet-admin-td-created tabular-nums">
                    {formatCreatedAt(order.createdAt)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </TooltipProvider>
  );
}
