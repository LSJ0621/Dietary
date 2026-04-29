// docs/screens/09-admin.md §3.2 — `/admin/orders` 관리자 주문 조회 테이블.
// 0.3 변경: 기존 `/admin`에 있던 테이블 로직을 본 라우트로 이전.
// RSC에서 searchParams로 status/sort/offset/select 파싱 → listAdminOrders → Empty/Table 분기.
// `?select=manual` 쿼리 진입 시 클라이언트 셸이 선택 모드를 0건으로 시작한다(대시보드 점프 시나리오).

import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listAdminOrders } from "@/lib/api/admin";
import type { OrderStatus } from "@/lib/types/order";
import type { AdminOrderSort } from "@/lib/types/admin";
import { AdminOrdersShell } from "../_components/admin-orders-shell";

// 백엔드 mutation(start-processing/complete) 후 router.refresh가 즉시 반영되도록
// RSC fetch 캐시를 끔.
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    status?: string;
    sort?: string;
    offset?: string;
    select?: string;
  }>;
}

const PAGE_SIZE = 10;

// 안전 파서 — 잘못된 값은 undefined로 떨어져 디폴트로 흐른다.
function parseStatus(v: string | undefined): OrderStatus | undefined {
  if (v === "pending" || v === "processing" || v === "completed" || v === "cancelled") {
    return v;
  }
  return undefined;
}

function parseSort(v: string | undefined): AdminOrderSort {
  if (v === "createdAt:asc") return "createdAt:asc";
  return "createdAt:desc"; // 기본
}

function parseOffset(v: string | undefined): number {
  if (!v) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export default async function AdminOrdersPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const status = parseStatus(sp.status);
  const sort = parseSort(sp.sort);
  const offset = parseOffset(sp.offset);
  // `?select=manual`이면 진입 즉시 선택 모드(0건 시작) — 09-admin §5.16
  const startInSelectionMode = sp.select === "manual";

  const filteredRes = await listAdminOrders({
    status,
    sort,
    limit: PAGE_SIZE,
    offset,
  });
  const counts = filteredRes.counts;
  const allTotal =
    counts.pending + counts.processing + counts.completed + counts.cancelled;

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          {allTotal === 0 ? (
            <EmptyAllState />
          ) : (
            <AdminOrdersShell
              total={filteredRes.total}
              allTotal={allTotal}
              counts={counts}
              items={filteredRes.items}
              status={status}
              sort={sort}
              offset={offset}
              pageSize={PAGE_SIZE}
              startInSelectionMode={startInSelectionMode}
            />
          )}
        </div>
      </main>
    </div>
  );
}

// 주문이 0건 — 전체 EmptyAll. 명세 §3.2 — /orders 보조 링크 함께 노출.
function EmptyAllState() {
  return (
    <div className="diet-empty-content">
      <ClipboardList size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
      <h1>아직 처리할 주문이 없어요.</h1>
      <p>접수된 주문이 들어오면 이곳에 표시됩니다.</p>
      <div className="diet-admin-empty-links">
        <Link href="/orders" className="diet-project-secondary-link">
          사용자 주문 목록 보기
          <ArrowRight size={14} strokeWidth={1.7} />
        </Link>
        <Link href="/admin" className="diet-project-secondary-link">
          대시보드로 돌아가기
          <ArrowRight size={14} strokeWidth={1.7} />
        </Link>
      </div>
    </div>
  );
}
