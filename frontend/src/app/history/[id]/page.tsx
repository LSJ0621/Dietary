// 03-history §2 — `/history/{id}` 종료 프로젝트 회상 화면.
// 주문 상세(/orders/{id})와 같은 표지·메타·요약을 재사용하되 timeline·취소 버튼은 미노출.
// 데이터: 기존 getPreview API로 종료 프로젝트의 cover + summary 받음 (dailyPages는 무시).

import { notFound } from "next/navigation";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { OrderDetailMeta } from "@/app/orders/[id]/_components/order-detail-meta";
import { OrderDetailSummary } from "@/app/orders/[id]/_components/order-detail-summary";
import { getProject } from "@/lib/api/project";
import { getPreview } from "@/lib/api/book-preview";
import { HistoryOrderCta } from "./_components/history-order-cta";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

export default async function HistoryDetailPage({ params }: PageProps) {
  const { id } = await params;

  // 프로젝트 조회 실패(404 등)는 history 진입 자체가 무의미 — notFound로.
  let project;
  try {
    project = await getProject(id);
  } catch {
    notFound();
  }

  // 종료 프로젝트의 표지·요약 — 기존 preview API 재활용.
  // dailyPages 필드도 응답에 들어오지만 본 화면에선 사용하지 않음(메모리 무시 비용 = 0).
  // 422(EMPTY_ORDER_RANGE 등)는 PreviewResult.ok=false로 정규화되어 옴 → notFound로 통일.
  const result = await getPreview(project.id, project.startDate, project.endDate);
  if (!result.ok) {
    notFound();
  }
  const preview = result.data;

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          <section className="diet-admin-detail">
            <OrderDetailMeta
              cover={preview.cover}
              projectId={project.id}
              rangeStart={project.startDate}
              rangeEnd={project.endDate}
              backHref="/history"
              backLabel="히스토리로"
              // status·createdAt 미전달 — 뱃지·접수일 미노출 (회상 화면이므로 주문 상태 무관).
              // 회상 화면에서 다시 한 권 주문 — back link 행 오른쪽 끝에 primary CTA로 노출.
              headerAction={<HistoryOrderCta preview={preview} />}
            />

            {/* timeline·액션이 없는 1열 레이아웃 — is-single-col modifier로 전환. */}
            <div className="diet-admin-detail-grid is-single-col">
              <div className="diet-admin-detail-col">
                <OrderDetailSummary
                  cover={preview.cover}
                  summary={preview.summary}
                />
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
