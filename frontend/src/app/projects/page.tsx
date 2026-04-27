// 07-projects-list — `/projects` 통합 목록.
// RSC에서 첫 12건 fetch → Empty/List 분기.
// "이전 책 더 꺼내기"·aria-live·CTA는 클라이언트 셸이 책임.
//
// force-dynamic — 06-projects-form mutation(생성·수정·닫기)이 즉시 반영되도록 RSC를 매 요청마다 평가.
// (admin·06과 같은 정책: mock globalThis 슬롯의 새 값이 router.refresh로 보여야 함.)

import Link from "next/link";
import { BookPlus, Plus } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";
import { listAllProjects } from "@/lib/api/projects-list";
import { ProjectsShell } from "./_components/projects-shell";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ case?: string }>;
}

export default async function ProjectsListPage({ searchParams }: PageProps) {
  const { case: caseId } = await searchParams;
  const initial = await listAllProjects(0, 12, caseId);

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {initial.total === 0 ? (
          <EmptyState />
        ) : (
          <div className="diet-content">
            <ProjectsShell initial={initial} caseId={caseId} pageSize={12} />
          </div>
        )}
      </main>
    </div>
  );
}

// §3.1 Empty — 활성·종료 모두 0건. "+ 새 책 시작" CTA로 06으로 안내.
function EmptyState() {
  return (
    <div className="diet-empty-content">
      <BookPlus size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
      <h2>아직 책장에 꽂아둔 책이 없어요.</h2>
      <p>첫 책을 시작해 볼까요?</p>
      {/* primary CTA — `.diet-empty-content > a` 기본 톤(녹색 라운드 버튼)을 그대로 사용. */}
      <Link href="/projects/new">
        <Plus size={16} strokeWidth={1.9} />새 책 시작
      </Link>
    </div>
  );
}
