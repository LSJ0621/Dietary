// docs/screens/08-orders-user.md — `/orders/{id}` 사용자 주문 상세.
// RSC에서 getOrder → notFound() 분기 + 셸 조립.
// snapshot은 cover + summary만 응답 (08 §10 NON-GOAL · API 05 §"snapshot 노출 정책").

import { notFound } from "next/navigation";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { getOrder } from "@/lib/api/orders";
import { OrderDetailShell } from "./_components/order-detail-shell";

// mock mutation(cancel) 즉시 반영 — 09-admin과 동일 사유.
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          <OrderDetailShell order={order} />
        </div>
      </main>
    </div>
  );
}
