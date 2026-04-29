// 05-entry — 종료 진입 라우트 `/projects/{id}/entries/{date}`.
// 활성 진입과 다른 점: project를 ID로 직접 조회. 없으면 notFound().
// 폼·인터랙션은 모두 EntryFormShell에 위임 — 활성/종료 동작 동일(§1).

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, CalendarOff } from "lucide-react";
import type { Project } from "@/lib/types/project";
import { getProject } from "@/lib/api/project";
import { getEntry } from "@/lib/api/entry";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { EntryFormShell } from "@/components/entry/entry-form-shell";
import { formatMonthDayWithDow, formatPeriod } from "@/lib/format";

interface PageProps {
  params: Promise<{ id: string; date: string }>;
}

function isInRange(date: string, project: Project): boolean {
  return date >= project.startDate && date <= project.endDate;
}

export default async function ProjectEntryPage({ params }: PageProps) {
  const { id, date } = await params;

  // 프로젝트 미존재 시 throw → notFound 화면.
  const project = await getProject(id).catch(() => null);
  if (!project) notFound();

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {!isInRange(date, project) ? (
          <OutOfRange project={project} date={date} />
        ) : (
          <EntryShellWithFetch project={project} date={date} />
        )}
      </main>
    </div>
  );
}

async function EntryShellWithFetch({
  project,
  date,
}: {
  project: Project;
  date: string;
}) {
  // 백엔드 GET /entries/{date} 가 200 + null 로 응답 → null 이면 EmptyDate/NewEntry 분기.
  // 그 외 에러는 throw해 error.tsx 경로로 노출.
  const entry = await getEntry(project.id, date);
  return (
    <div className="diet-entry-page">
      <EntryFormShell project={project} date={date} initialEntry={entry} />
    </div>
  );
}

function OutOfRange({
  project,
  date,
}: {
  project: Project;
  date: string;
}) {
  // 종료 책의 기간 안 첫날을 보조 링크로 (기준일 내에 들어가는 가장 가까운 날 — startDate).
  const nearest = project.startDate;
  return (
    <div className="diet-empty-content">
      <CalendarOff size={36} strokeWidth={1.4} aria-hidden="true" />
      <h2>이 날은 책 기간 밖이에요.</h2>
      <p>
        <strong>{formatMonthDayWithDow(date)}</strong>은(는){" "}
        <em>{project.name}</em> 기간({formatPeriod(project.startDate, project.endDate)})에
        포함되어 있지 않아요.
      </p>
      <Link href={`/projects/${project.id}/entries/${nearest}`}>
        <BookOpen size={16} strokeWidth={1.7} />
        기간 안 날짜로 가기
      </Link>
      <Link
        href={`/history/${project.id}`}
        className="diet-project-secondary-link"
      >
        <ArrowLeft size={14} strokeWidth={1.7} />책으로 돌아가기
      </Link>
    </div>
  );
}
