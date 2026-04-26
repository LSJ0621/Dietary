// docs/screens/03-history.md §2 — `/history/{id}` 종료 프로젝트 콘텐츠 다시 보기.
// 02-project ProjectShell·ProjectSummaryHeader를 그대로 재사용 (status 분기는 헤더가 처리).
// 데이터 출처만 getProject(id)로 변경. 활성 프로젝트와 달리 ID가 URL에 명시.

import { notFound } from "next/navigation";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { ProjectSummaryHeader } from "@/app/project/_components/project-summary-header";
import { ProjectShell } from "@/app/project/_components/project-shell";
import { getProject } from "@/lib/api/project";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string }>;
}

export default async function HistoryDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { date } = await searchParams;

  let project;
  try {
    project = await getProject(id);
  } catch {
    notFound();
  }

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content">
          <ProjectSummaryHeader project={project} />
          <ProjectShell
            project={project}
            initialDate={resolveInitialDate(project, date)}
          />
        </div>
      </main>
    </div>
  );
}

// 종료 프로젝트는 endDate가 자연스러운 진입점 — "마지막 페이지부터 회상".
// URL ?date= 우선, 없으면 endDate. 02-project의 resolveInitialDate와 동일한 클램프 규칙.
function resolveInitialDate(
  project: { startDate: string; endDate: string },
  fromUrl: string | undefined,
): string {
  if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) {
    if (fromUrl >= project.startDate && fromUrl <= project.endDate) {
      return fromUrl;
    }
  }
  return project.endDate;
}
