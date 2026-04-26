// /orders stub — 04-book-preview의 "그 책 보러 가기" 링크가 닿는 자리.
// 본 라운드 범위는 stub만. 실제 주문 목록은 후속 화면에서 구현.

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Sidebar } from "@/app/_components/sidebar";
import { SiteHeader } from "@/app/_components/site-header";

export default function OrdersStubPage() {
  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        <div className="diet-empty-content">
          <h1>주문 목록은 아직 준비 중이에요.</h1>
          <p>곧 한 권 한 권의 진행 상태를 한눈에 보여드릴게요.</p>
          <Link href="/">
            홈으로 돌아가기
            <ArrowRight size={18} strokeWidth={1.8} />
          </Link>
        </div>
      </main>
    </div>
  );
}
