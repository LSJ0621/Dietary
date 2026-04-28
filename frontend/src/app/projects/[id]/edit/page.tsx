// 06-projects-form — `/projects/{id}/edit` (Edit + EditNotFound).
// RSC에서 `getProject(id)` 호출 → 404면 notFound(), 성공이면 폼 prefill.
// 활성·종료 모두 편집 가능 (FR-L1-P06). 책 닫기 버튼은 활성에만 노출 (셸이 분기).
//
// 케이스 토글:
//   - 기본 (활성 ID)  → Edit 활성 모드 (책 닫기 노출)
//   - 종료 ID        → Edit 종료 모드 (책 닫기 비노출)
//   - `?case=range-shrink` → 저장 시 422 시뮬 + 자동 보정 동작 검증
//
// force-dynamic — mock mutation 반영 (mockUpdateProject로 활성 mutation 즉시 보임).

import { notFound } from "next/navigation";
import { BusinessError } from "@/lib/api/client";
import { getProject } from "@/lib/api/project";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { ProjectFormShell } from "@/components/projects/project-form-shell";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ case?: string }>;
}

export default async function EditProjectPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { case: caseId } = await searchParams;

  // mock·실 백엔드 모두 — 미존재 시 throw → notFound 화면.
  // PROJECT_NOT_FOUND만 notFound로, 다른 에러는 throw 그대로 (Next.js error.tsx 경로).
  const project = await getProject(id).catch((err) => {
    if (err instanceof BusinessError && err.code === "PROJECT_NOT_FOUND") {
      return null;
    }
    throw err;
  });
  if (!project) notFound();

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-content projects-form-page">
          <ProjectFormShell initialProject={project} caseId={caseId} />
        </div>
      </main>
    </div>
  );
}
