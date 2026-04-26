"use client";

import { useEffect, useState } from "react";
import { formatDateLong } from "@/lib/format";

// docs/screens/00-layout.md §4 — 좌측 인사말(요일 풀) + 오늘 날짜. 우측 비움.

const GREETING_BY_DOW: Record<number, string> = {
  0: "오늘의 책장이 열렸어요.",
  1: "한 주의 첫 줄을 시작해 볼까요?",
  2: "오늘은 어떤 하루였나요?",
  3: "반환점에서, 한 줄 남기기.",
  4: "천천히, 한 페이지씩.",
  5: "한 주의 마지막 한 줄을 채울 시간.",
  6: "여유로운 하루의 한 줄.",
};

export function SiteHeader() {
  // SSR/CSR mismatch 회피: 클라이언트에서 한 번 마운트된 후 그림
  // (서버는 사용자의 시간대를 모르므로 날짜 라벨은 클라이언트 책임)
  const [greeting, setGreeting] = useState<string | null>(null);
  const [dateLabel, setDateLabel] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    setGreeting(GREETING_BY_DOW[now.getDay()]);
    setDateLabel(formatDateLong(now.toISOString().slice(0, 10)));
  }, []);

  return (
    <header className="diet-topbar">
      <div>
        <h1>{greeting ?? " "}</h1>
        <p>{dateLabel ?? " "}</p>
      </div>
      {/* 우측 영역 비움 — 프로필/알림/검색은 의도적으로 두지 않음 (00-layout §9 NON-GOAL) */}
    </header>
  );
}
