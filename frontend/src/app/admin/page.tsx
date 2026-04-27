// docs/screens/09-admin.md — `/admin` 관리자 주문 처리 테이블.
// RSC에서 searchParams로 status/sort/offset 파싱 → listAdminOrders → Empty/Table 분기.
// 페이지네이션·필터·정렬 URL 동기화는 Client 셸이 책임.
//
// 사이드바 정책 (§의도적 제외): /admin도 셸은 그대로 그리지만 사이드바의 어떤 메뉴도 활성화되지 않는다
// (sidebar.tsx의 정확 매칭 정책 — `/admin`이 매칭 prefix에 없음). 추가 변경 불필요.

import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listAdminOrders } from "@/lib/api/admin";
import type { OrderStatus } from "@/lib/types/order";
import type { AdminOrderSort } from "@/lib/types/admin";
import { AdminOrdersShell } from "./_components/admin-orders-shell";

// mock store mutation(start-processing/complete) 후 router.refresh가 즉시 반영되도록
// RSC fetch 캐시를 끔 — Next.js 기본 force-cache가 mutated 시드를 stale로 들고 있어
// 1라운드 검증에서 timeline UI 갱신 누락 차단력이 잡혔던 원인. 백엔드 단계에서는
// 적절한 cache 정책을 다시 결정한다(BE-AD7 후속).
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    status?: string;
    sort?: string;
    offset?: string;
    case?: string;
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

export default async function AdminPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const status = parseStatus(sp.status);
  const sort = parseSort(sp.sort);
  const offset = parseOffset(sp.offset);

  // 카운트 보조 텍스트(§5.1) — BE-AD1이 응답에 counts를 추가하기 전까지는
  // 전체 호출을 한 번 더 해서 status별로 집계. 4번 호출 회피하려고 limit=100 + 클라이언트 집계.
  // (8건 mock에서는 부담 없음. 실 백엔드에서 BE-AD1 보강 시 fetch 1회로 정리.)
  const allRes = await listAdminOrders(
    { sort, limit: 100, offset: 0 },
    sp.case,
  );
  const counts = countByStatus(allRes.items);

  // 본 표시용 — status 필터 적용 + 페이지네이션.
  const filteredRes = await listAdminOrders(
    { status, sort, limit: PAGE_SIZE, offset },
    sp.case,
  );

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          {allRes.total === 0 ? (
            <EmptyAllState />
          ) : (
            <AdminOrdersShell
              total={filteredRes.total}
              allTotal={allRes.total}
              counts={counts}
              items={filteredRes.items}
              status={status}
              sort={sort}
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

// 주문이 0건 — 전체 EmptyAll. 명세 §3.1 — /orders 보조 링크 함께 노출(운영자 시점에서
// 사용자 주문 목록이 진짜로 비어있는지 교차 확인할 수 있도록).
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
        <Link href="/" className="diet-project-secondary-link">
          홈으로 돌아가기
          <ArrowRight size={14} strokeWidth={1.7} />
        </Link>
      </div>
    </div>
  );
}
