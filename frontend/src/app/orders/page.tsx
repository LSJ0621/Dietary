// 08-orders-user — `/orders` 사용자 주문 목록.
// RSC에서 `searchParams.status` 파싱 → listOrders → Empty/Shell 분기.
// 누적 로드(`이전 주문 더 꺼내기`)는 클라이언트 셸이 책임 — URL에는 status만 박는다.
//
// 사이드바 정책: 사이드바 5번째 메뉴 "주문 내역"이 본 화면을 가리킨다(00-layout §3.1).
// 사이드바의 정확 매칭(`/orders` 또는 `/orders/...`)으로 활성 표시.

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listOrders } from "@/lib/api/orders";
import type { OrderStatus } from "@/lib/types/order";
import { OrdersShell } from "./_components/orders-shell";

// 백엔드 mutation(cancel) 후 router.refresh가 즉시 반영되도록 RSC fetch 캐시를 끔(09-admin과 동일).
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ status?: string }>;
}

const PAGE_SIZE = 12;

function parseStatus(v: string | undefined): OrderStatus | undefined {
  if (
    v === "pending" ||
    v === "processing" ||
    v === "completed" ||
    v === "cancelled"
  ) {
    return v;
  }
  return undefined;
}

export default async function OrdersPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const status = parseStatus(sp.status);

  // BE-OU1 ✅ — 응답에 counts 객체가 시점 무관 풀 전체 집계로 함께 도착.
  // 칩 라벨용 추가 호출이 불필요해 fetch 1회로 카운트·표시 데이터 모두 확보.
  const initial = await listOrders({ status, limit: PAGE_SIZE });
  const counts = initial.counts;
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
              initial={initial}
              status={status}
              pageSize={PAGE_SIZE}
            />
          )}
        </div>
      </main>
    </div>
  );
}

// 주문 0건 — 책장 메타포 톤(03-history Empty와 호흡 통일).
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
