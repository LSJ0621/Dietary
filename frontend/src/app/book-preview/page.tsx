// docs/screens/04-book-preview.md — `/book-preview`.
// RSC에서:
// 1) 프로젝트 옵션 1회 fetch (활성 + 종료)
// 2) §3.1 자동 선택 규칙으로 진입할 projectId 결정
// 3) projectId·rangeStart·rangeEnd로 미리보기 fetch (§3.2 트리거)
// 4) NoProjects / EmptyRange / Error 분기는 RSC에서 그림. Preview는 Shell이 맡음.

import Link from "next/link";
import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import {
  getPreview,
  getProjectOptions,
} from "@/lib/api/book-preview";
import type { PreviewErrorCode } from "@/lib/types/book-preview";
import type { Project } from "@/lib/types/project";
import { BookPreviewShell } from "./_components/book-preview-shell";
import { EmptyRangeShell } from "./_components/empty-range-shell";

interface PageProps {
  searchParams: Promise<{
    projectId?: string;
    rangeStart?: string;
    rangeEnd?: string;
    case?: string;
  }>;
}

export default async function BookPreviewPage({ searchParams }: PageProps) {
  const { projectId, rangeStart, rangeEnd, case: caseId } = await searchParams;

  const options = await getProjectOptions(caseId);

  // §3.1 자동 선택 규칙
  const autoSelected = autoSelectProject(options, projectId);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {autoSelected === null ? (
          <NoProjectsState />
        ) : (
          <PreviewBody
            project={autoSelected}
            requestedRangeStart={rangeStart}
            requestedRangeEnd={rangeEnd}
            options={options}
            caseId={caseId}
          />
        )}
      </main>
    </div>
  );
}

// 활성 1개 → 가장 최근 종료 → 둘 다 없으면 null.
// URL projectId가 있으면 그것 우선(존재하면).
function autoSelectProject(
  options: Awaited<ReturnType<typeof getProjectOptions>>,
  fromUrl: string | undefined,
): Project | null {
  const all = [
    ...(options.active ? [options.active] : []),
    ...options.completed,
  ];
  if (fromUrl) {
    const match = all.find((p) => p.id === fromUrl);
    if (match) return match;
    // URL에 있는 id가 옵션에 없으면 자동 선택 폴백 (PROJECT_NOT_FOUND는 미리보기 응답에서 잡힘)
  }
  if (options.active) return options.active;
  if (options.completed.length > 0) return options.completed[0]; // 가장 최근 종료
  return null;
}

interface PreviewBodyProps {
  project: Project;
  requestedRangeStart: string | undefined;
  requestedRangeEnd: string | undefined;
  options: Awaited<ReturnType<typeof getProjectOptions>>;
  caseId: string | undefined;
}

async function PreviewBody({
  project,
  requestedRangeStart,
  requestedRangeEnd,
  options,
  caseId,
}: PreviewBodyProps) {
  // 구간 디폴트 — 프로젝트 전체. 입력이 있어도 프로젝트 범위로 클램프(잘못된 값 방어).
  const rangeStart = clampDate(
    requestedRangeStart ?? project.startDate,
    project.startDate,
    project.endDate,
  );
  const rangeEnd = clampDate(
    requestedRangeEnd ?? project.endDate,
    project.startDate,
    project.endDate,
  );

  const result = await getPreview(project.id, rangeStart, rangeEnd, caseId);

  if (!result.ok) {
    if (result.error === "EMPTY_ORDER_RANGE") {
      // B3 — EmptyRange 케이스에서도 컨트롤 바를 함께 노출. 본문만 빈 안내로 대체.
      return (
        <div className="diet-book-preview-content">
          <EmptyRangeShell
            options={options}
            project={project}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
          />
        </div>
      );
    }
    return <ErrorState code={result.error} />;
  }

  return (
    <div className="diet-book-preview-content">
      <BookPreviewShell
        options={options}
        project={project}
        preview={result.data}
        caseId={caseId}
      />
    </div>
  );
}

function clampDate(value: string, min: string, max: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

// ── 상태 컴포넌트 ──────────────────────────────────────────────

function NoProjectsState() {
  return (
    <div className="diet-empty-content">
      <BookOpen size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
      <h1>아직 펼쳐볼 책이 없어요.</h1>
      <p>새 한 권을 시작해 천천히 채워볼까요?</p>
      <Link href="/projects/new">
        새 책 시작하기
        <Plus size={18} strokeWidth={1.8} />
      </Link>
    </div>
  );
}

function ErrorState({ code }: { code: PreviewErrorCode }) {
  const message = errorMessage(code);
  return (
    <div className="diet-empty-content">
      <h1>{message}</h1>
      <p>잠시 후 다시 시도해 주세요.</p>
      <Link href="/book-preview">
        다른 책 보기
        <ArrowRight size={18} strokeWidth={1.8} />
      </Link>
    </div>
  );
}

// 명세 §10 에러 메시지 표.
// EMPTY_ORDER_RANGE는 ErrorState로 오지 않음 — PreviewBody에서 EmptyRangeState로 별도 분기 (dead branch 제거).
function errorMessage(code: PreviewErrorCode): string {
  switch (code) {
    case "PROJECT_NOT_FOUND":
      return "책을 찾을 수 없어요.";
    case "INVALID_RANGE":
      return "끝나는 날짜가 시작 날짜보다 빠르면 안 돼요.";
    case "RANGE_OUT_OF_PROJECT":
      return "선택한 기간이 책의 기간을 벗어나요.";
    default:
      return "책 미리보기를 불러오지 못했어요.";
  }
}
