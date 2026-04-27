"use client";

// 06-projects-form §5.1 — 진입 헤더.
// "← 뒤로"는 dirty 가드를 거치므로 onBack 콜백 (Link X).
// 페이지 제목 h2 + 모드 뱃지(편집일 때만 활성/종료).

import { ArrowLeft } from "lucide-react";

interface Props {
  mode: "new" | "edit";
  status?: "active" | "completed";
  onBack: () => void;
}

export function ProjectFormHeader({ mode, status, onBack }: Props) {
  return (
    <header className="projects-form-header">
      <button
        type="button"
        className="projects-form-back"
        onClick={onBack}
        aria-label="뒤로 가기"
      >
        <ArrowLeft size={14} strokeWidth={1.7} />
        <span>뒤로</span>
      </button>
      <div className="projects-form-headtext">
        {/* h2 — 페이지 위계: h1(SiteHeader 인사말) / h2(페이지 제목) / h3(섹션) */}
        <h2>{mode === "new" ? "새 책 시작" : "책 편집"}</h2>
        {mode === "edit" && status && (
          <p className="projects-form-submeta">
            <span
              className={
                status === "completed"
                  ? "projects-form-badge is-completed"
                  : "projects-form-badge"
              }
            >
              {status === "completed" ? "종료" : "활성"}
            </span>
          </p>
        )}
      </div>
    </header>
  );
}
