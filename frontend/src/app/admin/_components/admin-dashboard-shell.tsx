// 09-admin §5.11~5.15 — 대시보드. KPI + 처리해야 하는 건 + 7일 추이 3영역.
//
// Server Component — 두 fetch(getAdminDashboard + listAdminOrders status=pending)를
// 단일 RSC에서 병렬 실행 후 자식에 props 주입. AdminPendingList 의 페이지네이션은
// 카드 자체에서 listAdminOrders 를 추가 호출한다.
//
// EmptyAll 분기: KPI 4종 모두 0 + pending total 0 + weeklyTrend 누적 0 → 비어있음.

import { ClipboardList } from "lucide-react";
import { getAdminDashboard, listAdminOrders } from "@/lib/api/admin";
import { AdminKpiCards } from "./admin-kpi-cards";
import { AdminPendingList } from "./admin-pending-list";
import { AdminWeeklyChart } from "./admin-weekly-chart";

const PENDING_PAGE_SIZE = 5;

export async function AdminDashboardShell() {
  // 두 fetch 병렬 — KPI/추이 + 처리해야 하는 건 첫 5개.
  const [dashboard, pendingList] = await Promise.all([
    getAdminDashboard(),
    listAdminOrders({
      status: "pending",
      sort: "createdAt:asc",
      limit: PENDING_PAGE_SIZE,
      offset: 0,
    }),
  ]);
  const { kpi, weeklyTrend } = dashboard;

  // EmptyAll 분기 — 어떤 데이터도 없음.
  const totalKpi =
    kpi.todayPending +
    kpi.totalPending +
    kpi.totalProcessing +
    kpi.thisWeekCompleted;
  const weeklyTotal = weeklyTrend.reduce(
    (acc, d) => acc + d.pending + d.completed,
    0,
  );
  const isEmpty =
    totalKpi === 0 && pendingList.total === 0 && weeklyTotal === 0;

  if (isEmpty) {
    return (
      <section className="diet-admin-dashboard">
        <header className="diet-admin-header">
          <h2>관리자 대시보드</h2>
        </header>
        <div className="diet-empty-content">
          <ClipboardList
            size={56}
            strokeWidth={1.3}
            className="diet-book-empty-icon"
          />
          <h1>아직 처리할 주문이 없어요.</h1>
          <p>접수된 주문이 들어오면 KPI와 추이가 이곳에 표시됩니다.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="diet-admin-dashboard">
      <header className="diet-admin-header">
        <h2>관리자 대시보드</h2>
        <p className="diet-admin-subcaption">
          접수 {kpi.totalPending} · 처리 중 {kpi.totalProcessing} · 이번 주 완료{" "}
          {kpi.thisWeekCompleted}
        </p>
      </header>

      <AdminKpiCards kpi={kpi} />

      <AdminPendingList
        initialItems={pendingList.items}
        initialTotal={pendingList.total}
        totalPending={kpi.totalPending}
        failedExportPending={kpi.failedExportPending}
      />

      <AdminWeeklyChart data={weeklyTrend} />
    </section>
  );
}
