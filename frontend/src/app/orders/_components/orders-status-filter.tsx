"use client";

// 08-orders-user §5.2 — 상태 필터 5종 칩.
// 09-admin의 AdminStatusFilter와 시각·동작은 동일. 컴포넌트를 재export하지 않고 파일을 분리한 이유는
// 사용자 시점/관리자 시점 카피·라벨이 후속에서 갈라질 가능성을 고려한 격리(현재는 같음).

import type { OrderStatus } from "@/lib/types/order";

interface Props {
  // null = 전체 (선택된 상태 없음)
  current: OrderStatus | null;
  counts: Record<OrderStatus, number>;
  allTotal: number;
  onChange: (next: OrderStatus | null) => void;
}

interface Chip {
  // null이 "전체" 칩
  value: OrderStatus | null;
  label: string;
  // 색 변형 — null(전체)은 중성, 나머지는 status 매핑
  toneClass: string;
}

const CHIPS: Chip[] = [
  { value: null, label: "전체", toneClass: "is-all" },
  { value: "pending", label: "접수", toneClass: "is-pending" },
  { value: "processing", label: "처리 중", toneClass: "is-processing" },
  { value: "completed", label: "완료", toneClass: "is-completed" },
  { value: "cancelled", label: "취소", toneClass: "is-cancelled" },
];

export function OrdersStatusFilter({ current, counts, allTotal, onChange }: Props) {
  return (
    <div
      className="diet-admin-status-filter"
      role="group"
      aria-label="주문 상태 필터"
    >
      {CHIPS.map((chip) => {
        const active = current === chip.value;
        const n = chip.value === null ? allTotal : counts[chip.value];
        return (
          <button
            key={chip.value ?? "all"}
            type="button"
            className={`diet-admin-status-chip ${chip.toneClass}${active ? " is-active" : ""}`}
            aria-pressed={active}
            onClick={() => onChange(chip.value)}
          >
            {chip.label}
            <span className="diet-admin-status-chip-count tabular-nums">{n}</span>
          </button>
        );
      })}
    </div>
  );
}
