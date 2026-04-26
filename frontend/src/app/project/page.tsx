import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { getActiveProject } from "@/lib/api/project";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { ProjectSummaryHeader } from "./_components/project-summary-header";
import { ProjectShell } from "./_components/project-shell";

interface PageProps {
  searchParams: Promise<{ case?: string; date?: string }>;
}

// docs/screens/02-project.md — `/project`.
// RSC에서 활성 프로젝트 1회 fetch + ?case=no-active 분기.
// 셸(달력·상세·리스트)은 클라이언트 컴포넌트가 책임.

export default async function ProjectPage({ searchParams }: PageProps) {
  const { case: caseId, date } = await searchParams;
  const project = await getActiveProject(caseId);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {project === null ? (
          <NoActiveProject />
        ) : (
          <div className="diet-content">
            <ProjectSummaryHeader project={project} />
            <ProjectShell
              project={project}
              initialDate={resolveInitialDate(project, date)}
            />
          </div>
        )}
      </main>
    </div>
  );
}

// 활성 0개 — "지금 펼쳐둔 책이 없어요." + CTA (§3 No Active)
// CTA 위계: primary(채움) "새 책 시작하기" + secondary(텍스트) "히스토리에서 보기"
function NoActiveProject() {
  return (
    <div className="diet-empty-content">
      <h1>지금 펼쳐둔 책이 없어요.</h1>
      <p>새 한 권을 시작해 천천히 채워볼까요?</p>
      <Link href="/projects/new">
        새 책 시작하기
        <Plus size={18} strokeWidth={1.8} />
      </Link>
      <Link href="/history" className="diet-project-secondary-link">
        히스토리에서 보기
        <ArrowRight size={14} strokeWidth={1.7} />
      </Link>
    </div>
  );
}

// 초기 진입 날짜 결정.
// URL `?date=` 우선 → 오늘 → endDate 중 더 이른 날 (오늘이 책 기간을 벗어났을 때 endDate로 클램프).
function resolveInitialDate(
  project: { startDate: string; endDate: string },
  fromUrl: string | undefined,
): string {
  if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) {
    // 책 기간 안이면 그대로 사용. 밖이면 클램프.
    if (fromUrl >= project.startDate && fromUrl <= project.endDate) {
      return fromUrl;
    }
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  if (todayIso < project.startDate) return project.startDate;
  if (todayIso > project.endDate) return project.endDate;
  return todayIso;
}
