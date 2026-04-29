import type { Metadata } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-kr",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SweetBook — 오늘의 한 줄, 한 권의 책",
  description:
    "감정 중심 다이어트 일지. 매일 한 번 몰아쓰는 기록을 한 권의 책으로 남깁니다.",
};

// 모든 페이지를 매 요청마다 SSR — backend fetch가 build time에 prerender 시도되는 것 차단.
// (page.tsx 9곳에 개별 force-dynamic 박는 대신 layout 한 곳에 일괄 적용)
// production build 시 backend가 떠있지 않아 ECONNREFUSED 회귀를 차단.
export const dynamic = "force-dynamic";

// TooltipProvider는 layout에 두지 않는다.
// 이유: TooltipProvider 자체가 클라이언트 컴포넌트(use client)라 layout 트리에 끼우면
// 하위의 useId(=Sidebar) prefix가 SSR/CSR 사이에서 어긋나 hydration mismatch가 발생.
// → 툴팁이 필요한 화면(예: 02-project)이 자체 컴포넌트 내에서 감싼다.
//
// Toaster: 05-entry §5.5 빈 기록 서버 422 안전망 등에서 토스트 사용. sonner 단일 인스턴스.
// next-themes 의존을 피하기 위해 components/ui/sonner.tsx에서 theme="light" 고정.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={notoSansKr.variable}>
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
