"use client";

// 05-entry §5.1 — 진입 헤더(얇게).
// 뒤로 + 책 제목·날짜 + 상태 뱃지 + 작성 모드(NewEntry/EditEntry).
// "← 뒤로"는 폼 dirty 가드를 거치므로 onBack 콜백 사용 (Link X).

import { ArrowLeft } from "lucide-react";
import type { Project } from "@/lib/types/project";
import { formatMonthDayWithDow } from "@/lib/format";

interface Props {
  project: Project;
  date: string; // YYYY-MM-DD
  mode: "new" | "edit";
  onBack: () => void;
}

export function EntryFormHeader({ project, date, mode, onBack }: Props) {
  return (
    <header className="diet-entry-form-header">
      <button
        type="button"
        className="diet-entry-form-back"
        onClick={onBack}
        aria-label="뒤로 가기"
      >
        <ArrowLeft size={14} strokeWidth={1.7} />
        <span>뒤로</span>
      </button>
      <div className="diet-entry-form-headtext">
        {/* h2 — 페이지 h1은 SiteHeader 인사말. 본 헤더는 책 제목·날짜라
            인사말 아래 한 단계 위계로 둠. (페이지: h1 인사말 / h2 책제목·날짜 / h3 슬롯명) */}
        <h2>
          {project.name}
          <span aria-hidden="true"> · </span>
          <span className="diet-entry-form-date">
            {formatMonthDayWithDow(date)}
          </span>
        </h2>
        <p className="diet-entry-form-submeta">
          <span
            className={
              project.status === "completed"
                ? "diet-entry-form-badge is-completed"
                : "diet-entry-form-badge"
            }
          >
            {project.status === "completed" ? "종료" : "활성"}
          </span>
          <span className="diet-entry-form-mode">
            {mode === "new" ? "새 기록" : "편집중"}
          </span>
        </p>
      </div>
    </header>
  );
}
