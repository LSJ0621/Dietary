// 05-entry — 활성 진입 라우트 `/entries/{date}`.
// RSC에서 활성 프로젝트 + 해당 날짜 entry를 fetch하고 케이스 분기.

import Link from "next/link";
import { ArrowLeft, BookOpen, CalendarOff, Plus } from "lucide-react";
import type { Project } from "@/lib/types/project";
import { getActiveProject } from "@/lib/api/project";
import { getEntry } from "@/lib/api/entry";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { EntryFormShell } from "@/components/entry/entry-form-shell";
import { formatMonthDayWithDow, formatPeriod } from "@/lib/format";

interface PageProps {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ case?: string }>;
}

// 날짜가 프로젝트 기간 안에 있는가
function isInRange(date: string, project: Project): boolean {
  return date >= project.startDate && date <= project.endDate;
}

// 진입 시 mock 케이스 토글:
// - ?case=no-active — getActiveProject가 null 반환
// - ?case=out-of-range — 별도 처리 불필요(URL의 date가 이미 기간 밖이면 자동 분기)
// - default / ?case=edit — 정상 진입, EntryFormShell이 NewEntry/EditEntry를 자동 결정
export default async function ActiveEntryPage({
  params,
  searchParams,
}: PageProps) {
  const { date } = await params;
  const { case: caseId } = await searchParams;

  const project = await getActiveProject(caseId);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {project === null ? (
          <NoActiveProject />
        ) : !isInRange(date, project) ? (
          <OutOfRange project={project} date={date} />
        ) : (
          <EntryShellWithFetch project={project} date={date} />
        )}
      </main>
    </div>
  );
}

// 별도 컴포넌트로 분리 — entry fetch가 RSC 안에서 try/catch 가능.
async function EntryShellWithFetch({
  project,
  date,
}: {
  project: Project;
  date: string;
}) {
  // 404(ENTRY_NOT_FOUND)는 getEntry가 null로 매핑 — 데이터 없는 날 NewEntry 분기.
  // 그 외 에러는 swallow하지 않고 throw해 Next error.tsx로 흘려야 사용자가 인지 가능.
  const entry = await getEntry(project.id, date);
  return (
    <div className="diet-entry-page">
      <EntryFormShell project={project} date={date} initialEntry={entry} />
    </div>
  );
}

// ── 분기 화면들 ──────────────────────────────────────────────────

// NoActiveProject — 활성 책 없음. /projects/new로 안내.
// h2 — 페이지 h1은 SiteHeader 인사말이 담당.
function NoActiveProject() {
  return (
    <div className="diet-empty-content">
      <h2>먼저 새 책을 시작해 주세요.</h2>
      <p>오늘의 한 줄을 담을 책이 아직 펼쳐져 있지 않아요.</p>
      <Link href="/projects/new">
        새 책 시작하기
        <Plus size={18} strokeWidth={1.8} />
      </Link>
    </div>
  );
}

// OutOfRange — URL의 date가 활성 책 기간 밖.
function OutOfRange({
  project,
  date,
}: {
  project: Project;
  date: string;
}) {
  // 기간 안 가장 가까운 날짜로 보조 링크. today를 기간으로 클램프.
  const todayIso = new Date().toISOString().slice(0, 10);
  const nearest =
    todayIso < project.startDate
      ? project.startDate
      : todayIso > project.endDate
        ? project.endDate
        : todayIso;

  return (
    <div className="diet-empty-content">
      <CalendarOff size={36} strokeWidth={1.4} aria-hidden="true" />
      <h2>이 날은 책 기간 밖이에요.</h2>
      <p>
        <strong>{formatMonthDayWithDow(date)}</strong>은(는){" "}
        <em>{project.name}</em> 기간({formatPeriod(project.startDate, project.endDate)})에
        포함되어 있지 않아요.
      </p>
      <Link href={`/entries/${nearest}`}>
        <BookOpen size={16} strokeWidth={1.7} />
        기간 안 날짜로 가기
      </Link>
      <Link href="/project" className="diet-project-secondary-link">
        <ArrowLeft size={14} strokeWidth={1.7} />
        내 프로젝트로
      </Link>
    </div>
  );
}
