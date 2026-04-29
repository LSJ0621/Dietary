"use client";

// 09-admin §5.1 / §5.16 — 페이지 헤더 + 필터 칩 + 정렬 드롭다운 + 테이블 + 페이지네이션 통합 셸.
// 0.3 변경: `[처리하기]` 버튼 + 선택 모드(체크박스 + 일괄 선택 + 일괄 처리) 추가.
//
// URL 동기화 정책:
//   - status 변경 → ?status= 갱신, offset 초기화(0)
//   - sort 변경  → ?sort= 갱신, offset 유지 (같은 데이터셋의 정렬 토글이라 페이지 보존이 자연스러움)
//   - offset 변경 → ?offset= 갱신만
//   - 기본값(status 없음, sort=desc, offset=0)은 쿼리에서 제거 — 깨끗한 URL.
//
// 선택 모드 종료 트리거:
//   - [취소] 버튼
//   - ESC 키
//   - 페이지/필터/정렬 변경 (떠내려간 선택 사고 방지)

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronsRight, X } from "lucide-react";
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
import { BulkConfirmModal } from "@/components/admin/bulk-confirm-modal";

interface Props {
  total: number; // 현재 필터 적용 후 total
  allTotal: number; // 필터 무관 전체 total
  counts: Record<OrderStatus, number>;
  items: AdminOrderListItem[];
  status: OrderStatus | undefined;
  sort: AdminOrderSort;
  offset: number;
  pageSize: number;
  // ?select=manual 진입 시 선택 모드를 0건으로 시작
  startInSelectionMode?: boolean;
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
  startInSelectionMode = false,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // 선택 모드 상태
  const [selectionMode, setSelectionMode] = useState(startInSelectionMode);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  // 페이지/필터/정렬 변경 시 선택 모드 자동 종료 + 체크 초기화.
  // 의존성: status·sort·offset가 바뀌면 새로운 데이터셋 → 떠내려간 선택 사고 방지.
  useEffect(() => {
    setSelectionMode((prev) => (startInSelectionMode ? prev : false));
    setSelectedIds(new Set());
    // startInSelectionMode는 RSC가 `?select=manual` 진입을 한 번 알려주는 용도라
    // 의존성에 넣지 않음 (이 effect는 페이지 변경 시 종료가 목적).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, sort, offset]);

  // ESC 키로 선택 모드 종료
  useEffect(() => {
    if (!selectionMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectionMode(false);
        setSelectedIds(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectionMode]);

  // 현재 페이지의 pending 행 ID 목록 — [모두 선택]/[해제] 대상
  const pendingIdsOnPage = useMemo(
    () => items.filter((it) => it.status === "pending").map((it) => it.id),
    [items],
  );
  const pendingCountOnPage = pendingIdsOnPage.length;

  // ── URL 빌더 ───────────────────────────────────────────────────
  // 부분 갱신 + 기본값 제거. status를 바꾸면 offset은 0으로 리셋.
  const buildUrl = useCallback(
    (next: {
      status?: OrderStatus | null; // null = 제거
      sort?: AdminOrderSort;
      offset?: number;
    }): string => {
      const params = new URLSearchParams(searchParams.toString());
      // ?select=manual은 진입 시그널 — 페이지/필터 변경하면 의도가 끝났다고 보고 제거.
      params.delete("select");

      if (next.status !== undefined) {
        if (next.status === null) params.delete("status");
        else params.set("status", next.status);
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
      return qs ? `/admin/orders?${qs}` : "/admin/orders";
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

  // 선택 모드 진입 — [처리하기] 클릭. 0건으로 시작, [모두 선택]이 일괄선택 역할.
  const enterSelectionMode = () => {
    setSelectionMode(true);
    setSelectedIds(new Set());
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelectedIds(new Set(pendingIdsOnPage));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  // 일괄 처리 모달 진입
  const openBulkConfirm = () => {
    if (selectedIds.size === 0) return;
    setConfirmOpen(true);
  };

  // 모달 onSuccess — 선택 모드 종료(체크 초기화는 이미 modal이 router.refresh로 데이터 새로고침)
  const handleBulkSuccess = () => {
    exitSelectionMode();
  };

  // 선택된 항목들 — 모달이 미리보기 리스트로 표시
  const selectedItems = useMemo(
    () => items.filter((it) => selectedIds.has(it.id)),
    [items, selectedIds],
  );
  const selectedIdArr = useMemo(() => Array.from(selectedIds), [selectedIds]);

  return (
    <section className="diet-admin">
      <header className="diet-admin-header">
        <h2>관리자 — 주문 조회</h2>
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
        <div className="flex items-center gap-2">
          <AdminSortDropdown current={sort} onChange={handleSortChange} />
          {/* [처리하기] — 선택 모드 진입. pending 풀이 1 이상일 때만 활성. */}
          {!selectionMode && (
            <button
              type="button"
              className="diet-admin-action-btn"
              onClick={enterSelectionMode}
              disabled={counts.pending === 0}
              aria-label="처리하기 — 선택 모드 진입"
            >
              <ChevronsRight size={14} strokeWidth={1.7} />
              처리하기
            </button>
          )}
        </div>
      </div>

      {/* 선택 모드 sticky 띠 */}
      {selectionMode && (
        <div className="diet-admin-selection-bar" role="region" aria-label="선택 모드">
          <span className="diet-admin-selection-info">
            선택 모드 — {selectedIds.size}건 선택
          </span>
          <div className="diet-admin-selection-actions">
            <button
              type="button"
              className="diet-admin-selection-btn"
              onClick={selectAllOnPage}
              disabled={pendingCountOnPage === 0}
              aria-label="현재 페이지의 pending 모두 선택"
            >
              모두 선택
            </button>
            <button
              type="button"
              className="diet-admin-selection-btn"
              onClick={clearSelection}
              disabled={selectedIds.size === 0}
            >
              해제
            </button>
            <button
              type="button"
              className="diet-admin-selection-btn"
              onClick={exitSelectionMode}
              aria-label="선택 모드 종료"
            >
              <X size={12} strokeWidth={1.8} />
              취소
            </button>
            <button
              type="button"
              className="diet-admin-selection-btn is-primary"
              onClick={openBulkConfirm}
              disabled={selectedIds.size === 0}
            >
              선택한 {selectedIds.size}건 처리
            </button>
          </div>
        </div>
      )}

      {/* 필터로 0건이 된 경우 — EmptyFiltered 분기 (§3.1) */}
      {items.length === 0 ? (
        <EmptyFilteredState
          status={status}
          onClear={() => handleStatusChange(null)}
        />
      ) : (
        <>
          <AdminOrdersTable
            items={items}
            selectionMode={selectionMode}
            selectedIds={selectedIds}
            onToggle={toggleId}
          />
          <OrdersPagination
            offset={offset}
            pageSize={pageSize}
            total={total}
            onOffsetChange={handleOffsetChange}
          />
        </>
      )}

      <BulkConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        items={selectedItems}
        ids={selectedIdArr}
        onSuccess={handleBulkSuccess}
      />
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
