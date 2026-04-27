"use client";

// 07-projects-list 통합 카드 — 활성·종료 1장 컴포넌트.
// 03-history `CompletedProjectCard`의 stretched-link 패턴 답습. 차이점 2가지:
//   1) 상태 뱃지 분기 — 활성("진행 중", 옅은 녹) / 종료("종료", 옅은 회)
//   2) 1차 액션 라우팅 분기 — 활성→/project / 종료→/history/{id}
//   3) 2차 액션(호버 보조) — 06 진입 *"편집"* → /projects/{id}/edit
//
// Client인 이유: 보조 버튼이 router.push 호출(중첩 <a> 회피).
// DOM 순서: <Link>(1차 액션)를 article 첫 자식으로 둬 키보드 Tab이 카드 → 보조 button 순으로 흐름.

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Book, Pencil } from "lucide-react";
import type { ProjectListItem } from "@/lib/api/projects-list";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

interface Props {
  project: ProjectListItem;
  // 첫 줄(데스크탑 4장) above-the-fold 카드는 LCP 최적화 대상.
  priority?: boolean;
}

// 기간(일) — endDate - startDate + 1
function totalDaysOf(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function ProjectCard({ project, priority = false }: Props) {
  const router = useRouter();
  const cover = imageUrl(project.coverImagePath);
  const total = totalDaysOf(project.startDate, project.endDate);
  const isActive = project.status === "active";

  // 1차 액션 라우팅 — 활성은 단일 활성이라 id 없이 /project, 종료는 책별 /history/{id}.
  const primaryHref = isActive ? "/project" : `/history/${project.id}`;
  const primaryAriaLabel = isActive
    ? `${project.name} 펼치기 (지금 쓰는 중)`
    : `${project.name} 기록 다시 보기`;

  // 2차 액션 — 06-projects-form 진입. stretched-link 위에서 클릭 가능.
  const handleSecondary = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    router.push(`/projects/${project.id}/edit`);
  };

  return (
    <article className="diet-history-card">
      {/* 카드 본체 = stretched-link. article 첫 자식으로 두어 키보드 Tab 1순위. */}
      <Link
        href={primaryHref}
        className="diet-history-card-link"
        aria-label={primaryAriaLabel}
      >
        <span className="sr-only">{primaryAriaLabel}</span>
      </Link>

      {/* 표지 영역 — 상태 뱃지 + 호버 보조 액션을 자식으로 가짐 */}
      <div className="diet-history-card-cover">
        {cover ? (
          <Image
            src={cover}
            alt={`${project.name} 표지`}
            width={320}
            height={400}
            className="diet-history-card-cover-img"
            sizes="(max-width: 480px) 90vw, (max-width: 1023px) 45vw, (max-width: 1279px) 30vw, 22vw"
            priority={priority}
          />
        ) : (
          // 00-layout §6.3 placeholder — 4:5 비율 유지
          <div className="diet-history-card-cover-placeholder" aria-hidden="true">
            <Book size={28} strokeWidth={1.5} />
            <small>{project.name}</small>
          </div>
        )}

        {/* 상태 뱃지 — 활성/종료 분기. 색 + 텍스트 이중 신호(§9). */}
        <span
          className={`diet-history-card-status${isActive ? " is-active" : ""}`}
        >
          {isActive ? "진행 중" : "종료"}
        </span>

        {/* 호버/포커스 시 페이드 인되는 보조 액션 — *"편집"* → 06.
            stretched-link 위(z-index:2)에서 클릭. DOM 마지막 = Tab 마지막 순서. */}
        <button
          type="button"
          className="diet-history-card-secondary"
          onClick={handleSecondary}
          aria-label={`${project.name} 정보 편집`}
        >
          <Pencil size={14} strokeWidth={1.7} />
          편집
        </button>
      </div>

      {/* 텍스트 영역 — 03-history와 동일 위계(h2). */}
      <div className="diet-history-card-meta">
        <h2 className="diet-history-card-name">{project.name}</h2>
        <p className="diet-history-card-period tabular-nums">
          {formatPeriod(project.startDate, project.endDate)} · {total}일
        </p>
      </div>
    </article>
  );
}
