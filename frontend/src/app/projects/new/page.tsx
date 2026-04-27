// 06-projects-form — `/projects/new` (New + NewBlocked).
// RSC에서 `getActiveProject()` 호출 → 200이면 NewBlocked 카드, 404(null)면 New 빈 폼.
//
// 케이스 토글:
//   - 기본(`/projects/new`)  → 활성 있으면 NewBlocked, 없으면 New
//   - `?case=no-active`     → 강제로 활성 없음으로 보고 New 빈 폼 (NewBlocked 비교 시연)
//
// force-dynamic — mock mutation(생성/닫기)이 즉시 반영되도록 RSC를 매 요청마다 평가.

import { getActiveProject } from "@/lib/api/project";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { ProjectFormShell } from "@/components/projects/project-form-shell";
import { NewBlockedCard } from "@/components/projects/new-blocked-card";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ case?: string }>;
}

export default async function NewProjectPage({ searchParams }: PageProps) {
  const { case: caseId } = await searchParams;
  const active = await getActiveProject(caseId);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content projects-form-page">
          {active ? (
            <NewBlockedCard activeProjectId={active.id} />
          ) : (
            <ProjectFormShell initialProject={null} />
          )}
        </div>
      </main>
    </div>
  );
}
