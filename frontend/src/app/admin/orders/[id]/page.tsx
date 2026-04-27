// docs/screens/09-admin.md — `/admin/orders/{id}` 상세.
// RSC에서 getAdminOrder → notFound() 분기 + 셸 조립.
// snapshot 전체(dailyPages 포함)를 RSC에서 받아 Client 셸로 흘려보낸다.

import { notFound } from "next/navigation";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { getAdminOrder } from "@/lib/api/admin";
import { AdminOrderShell } from "./_components/admin-order-shell";

// mock mutation 즉시 반영 (admin/page.tsx와 동일 사유 — start-processing/complete 후
// router.refresh가 진짜 새 시드를 가져와야 timeline UI가 갱신됨).
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ case?: string }>;
}

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { case: caseId } = await searchParams;

  const order = await getAdminOrder(id);
  if (!order) notFound();

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          <AdminOrderShell order={order} caseId={caseId} />
        </div>
      </main>
    </div>
  );
}
