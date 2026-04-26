// docs/screens/03-history.md — `/history`.
// RSC에서 첫 12건 fetch → Empty/List 분기.
// "이전 책 더 꺼내기"·aria-live는 클라이언트 셸이 책임.

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listCompletedProjects } from "@/lib/api/history";
import { getActiveProject } from "@/lib/api/project";
import { HistoryShell } from "./_components/history-shell";

interface PageProps {
  searchParams: Promise<{ case?: string }>;
}

export default async function HistoryPage({ searchParams }: PageProps) {
  const { case: caseId } = await searchParams;

  // 첫 12건과 활성 여부를 병렬 fetch — Empty 케이스에서 활성 안내 보조 링크 노출 여부 결정
  const [initial, active] = await Promise.all([
    listCompletedProjects(0, 12, caseId),
    getActiveProject(),
  ]);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {initial.total === 0 ? (
          <EmptyState hasActive={active !== null} />
        ) : (
          <div className="diet-content">
            <HistoryShell initial={initial} caseId={caseId} pageSize={12} />
          </div>
        )}
      </main>
    </div>
  );
}

// §3 Empty 카피 — 책장 메타포. 활성 프로젝트가 있으면 "내 프로젝트로 가기" 보조 링크.
function EmptyState({ hasActive }: { hasActive: boolean }) {
  return (
    <div className="diet-empty-content">
      <BookOpen size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
      <h1>아직 마무리한 책이 없어요.</h1>
      <p>한 권을 닫으면 여기 책장에 꽂혀요.</p>
      {hasActive && (
        <Link href="/project" className="diet-project-secondary-link">
          내 프로젝트로 가기
          <ArrowRight size={14} strokeWidth={1.7} />
        </Link>
      )}
    </div>
  );
}
