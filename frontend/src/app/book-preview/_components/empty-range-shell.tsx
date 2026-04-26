// 04-book-preview EmptyRange 케이스 셸 — 컨트롤 바 + 본문 빈 안내.
// B3 — EmptyRangeState에서도 컨트롤 바를 유지해 "다른 책 보기" 수단을 끊지 않는다.
// 본문은 BookPreviewShell의 stage 영역과 같은 위치에 빈 안내 텍스트로 대체.

"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen } from "lucide-react";
import type { ProjectOptions } from "@/lib/types/book-preview";
import type { Project } from "@/lib/types/project";
import { ControlBar } from "./control-bar";

interface Props {
  options: ProjectOptions;
  project: Project;
  rangeStart: string;
  rangeEnd: string;
}

export function EmptyRangeShell({ options, project, rangeStart, rangeEnd }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleProjectChange = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("projectId", id);
      // 프로젝트 전환 시 구간은 리셋
      params.delete("rangeStart");
      params.delete("rangeEnd");
      router.push(`/book-preview?${params.toString()}`);
    },
    [router, searchParams],
  );

  const handleRangeApply = useCallback(
    (start: string, end: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("projectId", project.id);
      params.set("rangeStart", start);
      params.set("rangeEnd", end);
      router.push(`/book-preview?${params.toString()}`);
    },
    [router, searchParams, project.id],
  );

  return (
    <div className="diet-book-preview-shell">
      <ControlBar
        // BookPreviewShell과 동일하게 prop 변화 시 key reset (A1).
        key={`${project.id}-${rangeStart}-${rangeEnd}`}
        options={options}
        selectedProjectId={project.id}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        projectStart={project.startDate}
        projectEnd={project.endDate}
        onProjectChange={handleProjectChange}
        onRangeApply={handleRangeApply}
      />

      <div className="diet-book-stage-wrap">
        <div className="diet-book-empty-range">
          <BookOpen size={48} strokeWidth={1.3} className="diet-book-empty-icon" />
          <h2>이 기간엔 펼칠 페이지가 없어요.</h2>
          <p>
            <strong>{project.name}</strong> · {rangeStart} ~ {rangeEnd}
          </p>
          <p>구간을 다시 골라 보거나 다른 책을 펼쳐 보세요.</p>
          <Link href="/book-preview" className="diet-book-empty-range-link">
            구간 다시 고르기
            <ArrowRight size={16} strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </div>
  );
}
