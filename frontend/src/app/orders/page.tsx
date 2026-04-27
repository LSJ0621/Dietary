// docs/screens/08-orders-user.md — `/orders` 사용자 주문 목록.
// RSC에서 searchParams로 status/offset/case 파싱 → listOrders → Empty/Grid 분기.
// 페이지네이션·필터 URL 동기화는 Client 셸이 책임.
//
// 사이드바 정책: /orders는 기본 nav 항목이 아님(00-layout §3 4메뉴) — sidebar.tsx의 정확 매칭에서
// 자연스럽게 비활성. 별도 처리 불필요.

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listOrders } from "@/lib/api/orders";
import type { OrderStatus } from "@/lib/types/order";
import { OrdersShell } from "./_components/orders-shell";

// mock store mutation(cancel) 후 router.refresh가 즉시 반영되도록 RSC fetch 캐시를 끔 —
// 09-admin과 같은 사유. 백엔드 단계에서는 적절한 cache 정책을 다시 결정한다.
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    status?: string;
    offset?: string;
    case?: string;
  }>;
}

const PAGE_SIZE = 12;

function parseStatus(v: string | undefined): OrderStatus | undefined {
  if (v === "pending" || v === "processing" || v === "completed" || v === "cancelled") {
    return v;
  }
  return undefined;
}

function parseOffset(v: string | undefined): number {
  if (!v) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export default async function OrdersPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const status = parseStatus(sp.status);
  const offset = parseOffset(sp.offset);

  // 카운트 보조 텍스트(§5.1) — 09-admin과 같은 패턴(BE-OU1 보강 전 임시 대응).
  // limit=100 + 클라이언트 집계. 8건 mock에서는 부담 없음.
  const allRes = await listOrders({ limit: 100, offset: 0, caseId: sp.case });
  const counts = countByStatus(allRes.items);

  // 본 표시용 — status 필터 적용 + 페이지네이션.
  const filteredRes = await listOrders({
    status,
    limit: PAGE_SIZE,
    offset,
    caseId: sp.case,
  });

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          {allRes.total === 0 ? (
            <EmptyAllState />
          ) : (
            <OrdersShell
              total={filteredRes.total}
              allTotal={allRes.total}
              counts={counts}
              items={filteredRes.items}
              status={status}
              offset={offset}
              pageSize={PAGE_SIZE}
            />
          )}
        </div>
      </main>
    </div>
  );
}

// 4종 카운트 — Record로 미리 0 채움.
function countByStatus(items: { status: OrderStatus }[]): Record<OrderStatus, number> {
  const c: Record<OrderStatus, number> = {
    pending: 0,
    processing: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const it of items) c[it.status]++;
  return c;
}

// 주문이 0건 — EmptyAll. 명세 §3.1 — 책 미리보기 CTA 함께 노출.
function EmptyAllState() {
  return (
    <div className="diet-empty-content">
      <BookOpen size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
      <h1>아직 책으로 만든 주문이 없어요.</h1>
      <p>책 미리보기에서 한 권 만들어 볼까요?</p>
      <Link href="/book-preview">
        책 미리보기 열기
        <ArrowRight size={18} strokeWidth={1.8} />
      </Link>
    </div>
  );
}
