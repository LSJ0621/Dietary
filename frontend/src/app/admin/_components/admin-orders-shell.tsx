"use client";

// 09-admin §5.1 — 페이지 헤더 + 필터 칩 + 정렬 드롭다운 + 테이블 + 페이지네이션 통합 셸.
// Client인 이유: 필터/정렬/페이지 변경 시 URL 동기화(useRouter.push) + 상태 칩의 즉시 반응.
//
// URL 동기화 정책:
//   - status 변경 → ?status= 갱신, offset 초기화(0)
//   - sort 변경  → ?sort= 갱신, offset 유지 (같은 데이터셋의 정렬 토글이라 페이지 보존이 자연스러움)
//   - offset 변경 → ?offset= 갱신만
//   - 기본값(status 없음, sort=desc, offset=0)은 쿼리에서 제거 — 깨끗한 URL.

import { useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  AdminOrderListItem,
  AdminOrderSort,
} from "@/lib/types/admin";
import type { OrderStatus } from "@/lib/types/order";
import { ORDER_STATUS_LABEL } from "@/lib/types/order";
import { AdminStatusFilter } from "./admin-status-filter";
import { AdminSortDropdown } from "./admin-sort-dropdown";
import { AdminOrdersTable } from "./admin-orders-table";
import { OrdersPagination } from "@/components/orders/pagination";

interface Props {
  total: number; // 현재 필터 적용 후 total
  allTotal: number; // 필터 무관 전체 total
  counts: Record<OrderStatus, number>;
  items: AdminOrderListItem[];
  status: OrderStatus | undefined;
  sort: AdminOrderSort;
  offset: number;
  pageSize: number;
}

export function AdminOrdersShell({
  total,
  allTotal,
  counts,
  items,
  status,
  sort,
  offset,
  pageSize,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── URL 빌더 ───────────────────────────────────────────────────
  // 부분 갱신 + 기본값 제거. status를 바꾸면 offset은 0으로 리셋.
  const buildUrl = useCallback(
    (next: {
      status?: OrderStatus | null; // null = 제거
      sort?: AdminOrderSort;
      offset?: number;
    }): string => {
      const params = new URLSearchParams(searchParams.toString());

      if (next.status !== undefined) {
        if (next.status === null) params.delete("status");
        else params.set("status", next.status);
        // status 바뀌면 offset 리셋
        params.delete("offset");
      }

      if (next.sort !== undefined) {
        if (next.sort === "createdAt:desc") params.delete("sort");
        else params.set("sort", next.sort);
      }

      if (next.offset !== undefined) {
        if (next.offset === 0) params.delete("offset");
        else params.set("offset", String(next.offset));
      }

      const qs = params.toString();
      return qs ? `/admin?${qs}` : "/admin";
    },
    [searchParams],
  );

  const handleStatusChange = useCallback(
    (next: OrderStatus | null) => {
      router.push(buildUrl({ status: next }));
    },
    [router, buildUrl],
  );

  const handleSortChange = useCallback(
    (next: AdminOrderSort) => {
      router.push(buildUrl({ sort: next }));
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
    <section className="diet-admin">
      <header className="diet-admin-header">
        <h2>관리자 — 주문 처리</h2>
        <p className="diet-admin-subcaption">
          모두 {allTotal}건 (접수 {counts.pending} · 처리 중 {counts.processing} · 완료 {counts.completed} · 취소 {counts.cancelled})
        </p>
      </header>

      <div className="diet-admin-toolbar">
        <AdminStatusFilter
          current={status ?? null}
          counts={counts}
          allTotal={allTotal}
          onChange={handleStatusChange}
        />
        <AdminSortDropdown current={sort} onChange={handleSortChange} />
      </div>

      {/* 필터로 0건이 된 경우 — EmptyFiltered 분기 (§3.1) */}
      {items.length === 0 ? (
        <EmptyFilteredState
          status={status}
          onClear={() => handleStatusChange(null)}
        />
      ) : (
        <>
          <AdminOrdersTable items={items} />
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
