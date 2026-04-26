// /orders/[id] stub — 04-book-preview에서 주문 접수 직후 도착하는 자리.
// 본 라운드 범위는 stub만. 실제 주문 상세는 후속 화면(05 또는 admin 라운드)에서 구현.

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";

interface PageProps {
  // 본 stub은 id를 화면에 직접 노출하지 않음 — 후속 라운드에서 fetch에 사용 예정.
  params: Promise<{ id: string }>;
}

export default async function OrderDetailStubPage({ params }: PageProps) {
  // id를 await로 소비만 해도 Next 15 규약 충족. 후속 PR에서 fetch 인자로 사용.
  await params;

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-empty-content">
          <BookOpen size={56} strokeWidth={1.3} className="diet-book-empty-icon" />
          <h1>주문이 접수됐어요.</h1>
          <p>곧 한 권으로 만들어 드릴게요. 잠시만 기다려 주세요.</p>
          <Link href="/">
            홈으로 돌아가기
            <ArrowRight size={18} strokeWidth={1.8} />
          </Link>
          <Link
            href="/book-preview"
            className="diet-project-secondary-link"
          >
            다른 책 보러 가기
            <ArrowRight size={16} strokeWidth={1.7} />
          </Link>
        </div>
      </main>
    </div>
  );
}
