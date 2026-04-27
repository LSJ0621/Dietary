"use client";

// 09-admin §5.1 — 상태 필터 5종 칩.
// 00-layout §6.2 색은 03-history `diet-history-order-pill`과 동일한 톤. 단,
// 본 컴포넌트는 토글 버튼이라 클릭 가능한 상태(aria-pressed) 표현이 추가됨.
//
// 칩 안에 카운트를 함께 표시 — "접수 3" 같은 형태. 화면에서 빠르게 분포 파악.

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

export function AdminStatusFilter({ current, counts, allTotal, onChange }: Props) {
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
