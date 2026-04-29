"use client";

// 09-admin §5.14 — "처리해야 하는 건" 카드.
//
// 카드 헤더에 [선택하기]·[처리] 버튼 + (실패 N · 접수 M) 카운트.
// 본문은 5개씩 페이지네이션(`[더 보기]`).
//
// 진입점: 대시보드(`/admin`)에서만 사용. `/admin/orders`의 [처리하기] 모드와는 별개.
// 두 화면이 동일 일괄 처리 컨트랙트(BulkConfirmModal)를 공유.

import { useState } from "react";
import { AlertTriangle, ChevronDown, Package } from "lucide-react";
import { listAdminOrders } from "@/lib/api/admin";
import type { AdminOrderListItem } from "@/lib/types/admin";
import { BulkConfirmModal } from "@/components/admin/bulk-confirm-modal";

interface Props {
  // RSC에서 초기 5건 fetch한 결과를 props로 주입 — 첫 paint를 빠르게.
  initialItems: AdminOrderListItem[];
  initialTotal: number;
  // 카드 헤더에 표시할 두 카운트
  totalPending: number; // = pending 전체(실패 포함). KPI totalPending과 동일
  failedExportPending: number; // = pending + lastExportFailureCode NOT NULL
}

const PAGE_SIZE = 5;

function shortId(id: string): string {
  return id.length <= 6 ? id : `…${id.slice(-6)}`;
}

// 접수일 표시 — Asia/Seoul KST.
function formatCreatedAt(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function AdminPendingList({
  initialItems,
  initialTotal,
  totalPending,
  failedExportPending,
}: Props) {
  // 누적 items — 더 보기 클릭 시 append.
  const [items, setItems] = useState<AdminOrderListItem[]>(initialItems);
  const [offset, setOffset] = useState<number>(initialItems.length);
  const [total, setTotal] = useState<number>(initialTotal);
  const [loading, setLoading] = useState(false);

  // 선택 모드 — [선택하기] 토글로 모든 행에 체크박스 등장.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 일괄 처리 확인 모달
  const [confirmOpen, setConfirmOpen] = useState(false);

  const hasMore = items.length < total;
  const freshCount = totalPending - failedExportPending;

  const loadMore = async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const res = await listAdminOrders({
        status: "pending",
        sort: "createdAt:asc",
        limit: PAGE_SIZE,
        offset,
      });
      setItems((prev) => [...prev, ...res.items]);
      setOffset((prev) => prev + res.items.length);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectionMode = () => {
    if (selectionMode) {
      // 종료 — 체크 초기화
      setSelectedIds(new Set());
      setSelectionMode(false);
    } else {
      setSelectionMode(true);
    }
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleProcess = () => {
    if (selectedIds.size === 0) return;
    setConfirmOpen(true);
  };

  // 모달 성공 후 — 선택 모드 종료 + 체크 초기화. 데이터 새로고침은 모달이 router.refresh로 처리.
  const handleSuccess = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  // 모달에 전달할 처리 대상
  const selectedItems = items.filter((i) => selectedIds.has(i.id));

  return (
    <section className="diet-admin-pending-list" aria-label="처리해야 하는 건">
      <header className="diet-admin-pending-header">
        <div className="diet-admin-pending-title">
          <h3>처리해야 하는 건</h3>
          <p className="diet-admin-pending-counts">
            <span className="diet-admin-pending-failed">
              실패 {failedExportPending}
            </span>
            {" · "}
            <span>접수 {freshCount}</span>
          </p>
        </div>
        <div className="diet-admin-pending-actions">
          <button
            type="button"
            className="diet-admin-bulk-btn"
            onClick={toggleSelectionMode}
            disabled={items.length === 0}
          >
            {selectionMode ? "선택 취소" : "선택하기"}
          </button>
          <button
            type="button"
            className="diet-admin-bulk-btn is-primary"
            onClick={handleProcess}
            disabled={!selectionMode || selectedIds.size === 0}
          >
            <Package size={14} strokeWidth={1.7} />
            처리 {selectedIds.size > 0 ? `(${selectedIds.size})` : ""}
          </button>
        </div>
      </header>

      {items.length === 0 ? (
        <div className="diet-admin-pending-empty" role="status">
          지금은 처리할 주문이 없어요.
        </div>
      ) : (
        <ul className="diet-admin-pending-rows" role="list">
          {items.map((item) => {
            const failed = item.lastExportFailureCode !== null;
            const checked = selectedIds.has(item.id);
            return (
              <li
                key={item.id}
                className={
                  failed
                    ? "diet-admin-pending-row is-failed"
                    : "diet-admin-pending-row"
                }
              >
                {selectionMode && (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(item.id)}
                    aria-label={`주문 ${item.id} 선택`}
                  />
                )}
                <div className="diet-admin-pending-meta">
                  <div className="diet-admin-pending-id">
                    주문 #{shortId(item.id)}
                    {failed && (
                      <span
                        className="diet-admin-pending-failed-tag"
                        title={item.lastExportFailureCode ?? ""}
                        aria-label="이전 일괄 처리에서 실패함"
                      >
                        <AlertTriangle size={12} strokeWidth={1.8} />
                        실패
                      </span>
                    )}
                  </div>
                  <div className="diet-admin-pending-project">
                    {item.projectName}
                  </div>
                  <div className="diet-admin-pending-quantity tabular-nums">
                    {item.quantity}권
                  </div>
                </div>
                <div className="diet-admin-pending-time">
                  {formatCreatedAt(item.createdAt)}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="diet-admin-pending-footer">
          <button
            type="button"
            className="diet-admin-bulk-btn"
            onClick={loadMore}
            disabled={loading}
          >
            {loading ? (
              "불러오는 중…"
            ) : (
              <>
                더 보기 <ChevronDown size={14} strokeWidth={1.7} />
              </>
            )}
          </button>
        </div>
      )}

      <BulkConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        items={selectedItems}
        ids={Array.from(selectedIds)}
        onSuccess={handleSuccess}
      />
    </section>
  );
}
