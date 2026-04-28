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

  // BE-OU1 ✅ — 백엔드가 응답에 counts 객체를 포함한다(시점 무관 풀 전체 집계).
  // 칩 라벨용 추가 호출(allRes) 제거 → fetch 1회로 카운트·표시 데이터 모두 확보.
  // allTotal 도 counts 4종 합으로 산출 — EmptyAll 분기는 그 합이 0인지로 판정.
  const filteredRes = await listOrders({
    status,
    limit: PAGE_SIZE,
    offset,
    caseId: sp.case,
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
            <OrdersShell
              total={filteredRes.total}
              allTotal={allTotal}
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
