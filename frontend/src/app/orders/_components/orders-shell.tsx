"use client";

// 08-orders-user — `/orders` 셸.
// 페이지 헤더(h2 "주문 내역" + 카운트 메타) + 상태 필터 + 카드 그리드 + "이전 주문 더 꺼내기".
//
// 누적 로드 패턴 (03-history HistoryShell과 동일 톤 — 책장 메타포 일관):
//   - 페이지 진입 시 첫 N건만 RSC fetch
//   - "이전 주문 더 꺼내기" 클릭 시 클라이언트가 추가 N건 누적
//   - 상태 필터 변경 시 URL `?status=` 갱신 → page.tsx 재진입 → useEffect로 누적 상태 리셋
//
// URL 동기화 정책:
//   - status 변경 → `?status=` (기본값=전체일 땐 키 제거)
//   - offset은 URL에 박지 않는다 — 누적 동선이라 공유 URL의 의미가 사라지는 책장 메타포 일관

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import type {
  OrderListItem,
  OrderListResponse,
  OrderStatus,
} from "@/lib/types/order";
import { ORDER_STATUS_LABEL } from "@/lib/types/order";
import { listOrders } from "@/lib/api/orders";
import { OrdersStatusFilter } from "./orders-status-filter";
import { OrdersGrid } from "./orders-grid";

interface Props {
  initial: OrderListResponse;
  status: OrderStatus | undefined;
  pageSize: number;
}

// 헤더 보조 카운트 — 색만으로 의미 전달 X (00-layout §6.2 색약 대응: 라벨 함께 표기).
const META_DOTS: { status: OrderStatus; label: string }[] = [
  { status: "pending", label: "접수" },
  { status: "processing", label: "처리 중" },
  { status: "completed", label: "완료" },
  { status: "cancelled", label: "취소" },
];

export function OrdersShell({ initial, status, pageSize }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // 누적 로드 상태 — initial이 바뀌면(필터 변경·새로고침) 리셋
  const [items, setItems] = useState<OrderListItem[]>(initial.items);
  const [total, setTotal] = useState<number>(initial.total);
  const counts = initial.counts;
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  // status 변경(=새 initial 도착) 시 누적 상태를 깨끗하게 리셋
  useEffect(() => {
    setItems(initial.items);
    setTotal(initial.total);
    setError(null);
    setAnnounce("");
  }, [initial]);

  const allTotal =
    counts.pending + counts.processing + counts.completed + counts.cancelled;
  const hasMore = items.length < total;

  // ── status 필터 URL 동기화 ──────────────────────────────────
  const handleStatusChange = useCallback(
    (next: OrderStatus | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === null) params.delete("status");
      else params.set("status", next);
      const qs = params.toString();
      router.push(qs ? `/orders?${qs}` : "/orders");
    },
    [router, searchParams],
  );

  // ── 더 꺼내기 ───────────────────────────────────────────
  const loadMore = () => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await listOrders({
          status,
          limit: pageSize,
          offset: items.length,
        });
        setItems((prev) => [...prev, ...res.items]);
        setTotal(res.total);
        const added = res.items.length;
        setAnnounce(added > 0 ? `${added}건 더 불러왔어요.` : "");
      } catch {
        setError("이전 주문을 더 꺼내지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  return (
    <section className="diet-orders">
      {/* §5.1 페이지 헤더 — 사용자가 가장 먼저 마주치는 의미 단위 */}
      <header className="diet-orders-header">
        <h2>주문 내역</h2>
        <p className="diet-orders-subcaption">
          모두 <span className="tabular-nums">{allTotal}</span>건
        </p>

        {/* 보조 카운트 — 점(시각) + 라벨(색약 대응) + 숫자 */}
        <ul className="diet-orders-meta-dots" aria-label="상태별 건수">
          {META_DOTS.map((d) => (
            <li
              key={d.status}
              className={`diet-orders-meta-dot is-${d.status}${counts[d.status] === 0 ? " is-zero" : ""}`}
            >
              <span className="diet-orders-meta-swatch" aria-hidden="true" />
              <span className="diet-orders-meta-label">{d.label}</span>
              <span className="diet-orders-meta-count tabular-nums">
                {counts[d.status]}
              </span>
            </li>
          ))}
        </ul>
      </header>

      {/* 누적 로드 알림 — 시각 숨김(접근성) */}
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>

      <div className="diet-orders-toolbar">
        <OrdersStatusFilter
          current={status ?? null}
          counts={counts}
          allTotal={allTotal}
          onChange={handleStatusChange}
        />
      </div>

      {items.length === 0 ? (
        <EmptyFilteredState
          status={status}
          onClear={() => handleStatusChange(null)}
        />
      ) : (
        <>
          <OrdersGrid items={items} />

          {error && (
            <p className="diet-project-error" role="status">
              {error}
            </p>
          )}

          {hasMore && (
            <div className="diet-orders-more-row">
              <button
                type="button"
                className="diet-orders-more-button"
                onClick={loadMore}
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2
                      size={14}
                      strokeWidth={1.7}
                      className="diet-orders-more-spin"
                    />
                    꺼내는 중...
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} strokeWidth={1.7} />
                    이전 주문 더 꺼내기
                  </>
                )}
              </button>
            </div>
          )}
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
