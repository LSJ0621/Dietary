// docs/screens/09-admin.md §3.1 — `/admin` 운영자 대시보드.
// 3영역: KPI 4 + 처리해야 하는 건(5개씩, [선택하기]/[처리]) + 최근 7일 추이.

import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { AdminDashboardShell } from "./_components/admin-dashboard-shell";

// 백엔드 mutation 후 router.refresh가 즉시 반영되도록 RSC fetch 캐시 끔.
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          <AdminDashboardShell />
        </div>
      </main>
    </div>
  );
}
