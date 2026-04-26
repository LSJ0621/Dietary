"use client";

// 03-history 셸 — 페이지 헤더 + 카드 그리드 + "이전 책 더 꺼내기" + aria-live 안내.
// 클라이언트인 이유: offset 누적·추가 로드·새로 불러온 권 수 안내(§9 aria-live).

import { useState, useTransition } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import type { CompletedProjectListResponse } from "@/lib/types/history";
import { listCompletedProjects } from "@/lib/api/history";
import { CompletedProjectCard } from "./completed-project-card";

interface Props {
  initial: CompletedProjectListResponse;
  caseId: string | undefined;
  pageSize: number;
}

export function HistoryShell({ initial, caseId, pageSize }: Props) {
  const [items, setItems] = useState(initial.items);
  // total은 fetch 응답마다 동기화 — 백엔드 §11 박제(주문 생성·취소 시 카운트 변동) 시점 회귀 방지.
  const [total, setTotal] = useState(initial.total);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const hasMore = items.length < total;

  const loadMore = () => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await listCompletedProjects(items.length, pageSize, caseId);
        setItems((prev) => [...prev, ...res.items]);
        setTotal(res.total);
        // §9 — 새 카드 영역에 polite 안내. 0/1/N 분기.
        const added = res.items.length;
        setAnnounce(added > 0 ? `${added}권 더 불러왔어요.` : "");
      } catch {
        setError("책장을 다시 펼치지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  return (
    <section className="diet-history">
      {/* §5.1 페이지 헤더 — "히스토리" + "책장에 N권".
          페이지 h1은 SiteHeader(인사말) 1개만 — 본 영역은 h2로 강등 (02·04·05 패턴 일관). */}
      <header className="diet-history-header">
        <h2>히스토리</h2>
        <p className="diet-history-subcaption">책장에 {formatTotal(total)}</p>
      </header>

      {/* §9 — 새로 불러온 권 수 안내. 시각적으로 숨김. */}
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>

      <div className="diet-history-grid">
        {items.map((p, idx) => (
          // 데스크탑 첫 줄(4장)은 above-the-fold — LCP 후보로 priority 부여.
          // 좁은 폭에서는 일부 카드가 below-the-fold가 되지만 priority는 hint이므로 안전.
          <CompletedProjectCard key={p.id} project={p} priority={idx < 4} />
        ))}
      </div>

      {error && (
        <p className="diet-project-error" role="status">
          {error}
        </p>
      )}

      {hasMore && (
        <div className="diet-history-more-row">
          <button
            type="button"
            className="diet-history-more-button"
            onClick={loadMore}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 size={14} strokeWidth={1.7} className="diet-history-more-spin" />
                꺼내는 중...
              </>
            ) : (
              <>
                <ChevronDown size={14} strokeWidth={1.7} />
                이전 책 더 꺼내기
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}

// 0/1/N 분기 — README §3.8 #7. 0은 Empty 케이스로 빠지므로 1/N만 처리.
function formatTotal(n: number): string {
  if (n === 1) return "1권";
  return `${n}권`;
}
