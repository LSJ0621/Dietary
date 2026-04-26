import Image from "next/image";
import Link from "next/link";
import { Book, PenLine } from "lucide-react";
import type { Project } from "@/lib/types/project";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

// 02-project §5.1 — 얇은 요약 헤더. 표지 + 이름 + 기간 + 편집 보조 링크.
// 4지표·진행률은 노출하지 않음 (홈에 위임).

interface Props {
  project: Project;
}

// 기간(일) — endDate - startDate + 1
function totalDaysOf(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function ProjectSummaryHeader({ project }: Props) {
  const cover = imageUrl(project.coverImagePath);
  const total = totalDaysOf(project.startDate, project.endDate);

  return (
    <section className="diet-project-summary">
      <div className="diet-project-summary-cover">
        {cover ? (
          <Image
            src={cover}
            alt=""
            width={120}
            height={120}
            className="diet-project-summary-cover-img"
            priority
          />
        ) : (
          // 00-layout §6.3 표지 placeholder — 옅은 회색 + Book 아이콘 + 이름 한 줄
          <div className="diet-project-summary-cover-empty" aria-hidden="true">
            <Book size={20} strokeWidth={1.6} />
            <small>{project.name}</small>
          </div>
        )}
      </div>
      <div className="diet-project-summary-meta">
        <span className="diet-project-summary-badge">진행 중</span>
        {/* h2 — SiteHeader가 페이지 h1, 그 다음 위계로 프로젝트명. 한 페이지 h1 1개 원칙. */}
        <h2>{project.name}</h2>
        <p>
          {formatPeriod(project.startDate, project.endDate)} · {total}일
        </p>
      </div>
      <div className="diet-project-summary-actions">
        <Link
          href={`/projects/${project.id}/edit`}
          className="diet-project-summary-edit"
        >
          <PenLine size={13} strokeWidth={1.7} />
          프로젝트 편집
        </Link>
      </div>
    </section>
  );
}
