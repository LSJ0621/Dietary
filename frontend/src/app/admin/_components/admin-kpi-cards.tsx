// 09-admin §5.12 — KPI 4카드 (Server).
// 가로 4분할(데스크탑) / 2x2(모바일). 카드 클릭 라우팅 X — 단순 표시.

import type { AdminDashboardKpi } from "@/lib/types/admin";

interface Props {
  kpi: AdminDashboardKpi;
}

interface Card {
  label: string;
  value: number;
  caption: string;
}

export function AdminKpiCards({ kpi }: Props) {
  const cards: Card[] = [
    { label: "오늘 접수", value: kpi.todayPending, caption: "오늘 새로 들어온 주문" },
    { label: "대기 중", value: kpi.totalPending, caption: "처리를 기다리는 주문" },
    { label: "처리 중", value: kpi.totalProcessing, caption: "지금 만들고 있는 책" },
    {
      label: "이번 주 완료",
      value: kpi.thisWeekCompleted,
      caption: "이번 주 보낸 책",
    },
  ];

  return (
    <div className="diet-admin-kpi-grid" role="group" aria-label="운영자 주요 지표">
      {cards.map((card) => (
        <article key={card.label} className="diet-admin-kpi-card">
          <span className="diet-admin-kpi-label">{card.label}</span>
          <span className="diet-admin-kpi-value tabular-nums">{card.value}</span>
          <span className="diet-admin-kpi-caption">{card.caption}</span>
        </article>
      ))}
    </div>
  );
}
