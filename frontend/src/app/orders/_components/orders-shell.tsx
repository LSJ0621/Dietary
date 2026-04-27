"use client";

// 08-orders-user §5.1·§5.2 — 페이지 헤더 + 필터 칩 + 카드 그리드 + 페이지네이션 통합 셸.
// Client인 이유: 필터/페이지 변경 시 URL 동기화(useRouter.push) + 칩 즉시 반응.
//
// URL 동기화 정책 (09-admin과 동일 정신, 정렬 차원 없음):
//   - status 변경 → ?status= 갱신, offset 초기화(0)
//   - offset 변경 → ?offset= 갱신만
//   - 기본값(status 없음, offset=0)은 쿼리에서 제거 — 깨끗한 URL.

import { useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { OrderListItem, OrderStatus } from "@/lib/types/order";
import { ORDER_STATUS_LABEL } from "@/lib/types/order";
import { OrdersStatusFilter } from "./orders-status-filter";
import { OrdersGrid } from "./orders-grid";
import { OrdersPagination } from "@/components/orders/pagination";

interface Props {
  total: number; // 현재 필터 적용 후 total
  allTotal: number; // 필터 무관 전체 total
  counts: Record<OrderStatus, number>;
  items: OrderListItem[];
  status: OrderStatus | undefined;
  offset: number;
  pageSize: number;
}

export function OrdersShell({
  total,
  allTotal,
  counts,
  items,
  status,
  offset,
  pageSize,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── URL 빌더 ───────────────────────────────────────────────────
  const buildUrl = useCallback(
    (next: { status?: OrderStatus | null; offset?: number }): string => {
      const params = new URLSearchParams(searchParams.toString());

      if (next.status !== undefined) {
        if (next.status === null) params.delete("status");
        else params.set("status", next.status);
        // status 바뀌면 offset 리셋
        params.delete("offset");
      }

      if (next.offset !== undefined) {
        if (next.offset === 0) params.delete("offset");
        else params.set("offset", String(next.offset));
      }

      const qs = params.toString();
      return qs ? `/orders?${qs}` : "/orders";
    },
    [searchParams],
  );

  const handleStatusChange = useCallback(
    (next: OrderStatus | null) => {
      router.push(buildUrl({ status: next }));
    },
    [router, buildUrl],
  );

  const handleOffsetChange = useCallback(
    (next: number) => {
      router.push(buildUrl({ offset: next }));
    },
    [router, buildUrl],
  );

  return (
    <section className="diet-orders">
      <header className="diet-orders-header">
        <h2>주문</h2>
        <p className="diet-orders-subcaption">
          모두 {allTotal}건 (접수 {counts.pending} · 처리 중 {counts.processing} · 완료 {counts.completed} · 취소 {counts.cancelled})
        </p>
      </header>

      <div className="diet-orders-toolbar">
        <OrdersStatusFilter
          current={status ?? null}
          counts={counts}
          allTotal={allTotal}
          onChange={handleStatusChange}
        />
      </div>

      {/* 필터로 0건이 된 경우 — EmptyFiltered 분기 (§3.1) */}
      {items.length === 0 ? (
        <EmptyFilteredState
          status={status}
          onClear={() => handleStatusChange(null)}
        />
      ) : (
        <>
          <OrdersGrid items={items} />
          <OrdersPagination
            offset={offset}
            pageSize={pageSize}
            total={total}
            onOffsetChange={handleOffsetChange}
          />
        </>
      )}
    </section>
  );
}

interface EmptyFilteredProps {
  status: OrderStatus | undefined;
  onClear: () => void;
}

function EmptyFilteredState({ status, onClear }: EmptyFilteredProps) {
  return (
    <div className="diet-admin-empty-filtered" role="status">
      <p>이 상태({status ? ORDER_STATUS_LABEL[status] : ""})의 주문이 없어요.</p>
      <button type="button" className="diet-admin-empty-clear" onClick={onClear}>
        전체 보기
      </button>
    </div>
  );
}
