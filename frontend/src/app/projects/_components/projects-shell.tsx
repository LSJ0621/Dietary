"use client";

// 07-projects-list 셸 — 페이지 헤더(카운트 + CTA) + 카드 그리드 + "이전 책 더 꺼내기" + aria-live.
// 03-history 셸을 답습하되 헤더 카피·CTA·카드 컴포넌트만 갈아끼움.
//
// 클라이언트인 이유: offset 누적·추가 로드·새로 불러온 권 수 안내(§7 aria-live).

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronDown, Loader2, Plus } from "lucide-react";
import { listAllProjects } from "@/lib/api/projects-list";
import type { ProjectListResponse } from "@/lib/api/projects-list";
import { ProjectCard } from "./project-card";

interface Props {
  initial: ProjectListResponse;
  caseId: string | undefined;
  pageSize: number;
}

export function ProjectsShell({ initial, caseId, pageSize }: Props) {
  const [items, setItems] = useState(initial.items);
  // total/activeCount/completedCount는 fetch 응답마다 동기화 — 06-form mutation 후
  // router.refresh가 진짜 새 시드를 가져와야 카운트가 갱신됨.
  const [total, setTotal] = useState(initial.total);
  const [activeCount, setActiveCount] = useState(initial.activeCount);
  const [completedCount, setCompletedCount] = useState(initial.completedCount);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const hasMore = items.length < total;

  const loadMore = () => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await listAllProjects(items.length, pageSize, caseId);
        setItems((prev) => [...prev, ...res.items]);
        setTotal(res.total);
        setActiveCount(res.activeCount);
        setCompletedCount(res.completedCount);
        // §7 — 새 카드 영역에 polite 안내. 0/1/N 분기.
        const added = res.items.length;
        setAnnounce(added > 0 ? `${added}권 더 불러왔어요.` : "");
      } catch {
        setError("책장을 다시 펼치지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  return (
    <section className="diet-history">
      {/* §5.1 페이지 헤더 — "책장" + 보조 텍스트 + "+ 새 책 시작" CTA */}
      <header className="diet-projects-header">
        <div>
          <h2>책장</h2>
          <p className="diet-history-subcaption">
            {formatSubcaption(total, activeCount, completedCount)}
          </p>
        </div>
        <Link href="/projects/new" className="diet-projects-new-cta">
          <Plus size={14} strokeWidth={1.9} />새 책 시작
        </Link>
      </header>

      {/* §7 — 새로 불러온 권 수 안내. 시각적으로 숨김. */}
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>

      <div className="diet-history-grid">
        {items.map((p, idx) => (
          // 첫 줄(데스크탑 4장) above-the-fold — LCP 후보로 priority 부여.
          <ProjectCard key={p.id} project={p} priority={idx < 4} />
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

// 보조 텍스트 0/1/N 분기 — README §3.8 #7 + 명세 §5.1.
//   0  → Empty 케이스로 빠지므로 본 함수에 진입 X (방어적으로 처리)
//   1  → "모두 1권"
//   N  → "모두 N권 (진행 중 X권 · 닫힌 책 Y권)"
function formatSubcaption(
  total: number,
  active: number,
  completed: number,
): string {
  if (total === 0) return "책장이 비어 있어요";
  if (total === 1) return "모두 1권";
  return `모두 ${total}권 (진행 중 ${active}권 · 닫힌 책 ${completed}권)`;
}
