"use client";

// 06-projects-form §5.5 — 액션 바.
// 취소(항상) / 책 닫기(Edit + active만) / 시작하기(New) | 저장하기(Edit) (type=submit).
// 폼 검증 결과(`disabledReason`)에 따라 저장 disabled + hint 노출.
// 부모(ProjectFormShell)가 <form>이라 저장은 form submit 경로로 흐른다.

import { Save, X } from "lucide-react";

interface Props {
  mode: "new" | "edit";
  // Edit + 활성일 때만 "책 닫기" 노출 (종료 책은 이미 closed)
  showCloseButton: boolean;
  saving: boolean;
  // 클라이언트 검증 사유 — null이면 통과. 사유가 있으면 저장 disabled + hint 표시.
  disabledReason: string | null;
  // 표지 업로드 진행 중 표시 (있으면 disabled 사유 1순위)
  uploading: boolean;
  onCancel: () => void;
  onCloseProject: () => void;
}

export function ProjectActionBar({
  mode,
  showCloseButton,
  saving,
  disabledReason,
  uploading,
  onCancel,
  onCloseProject,
}: Props) {
  // 우선순위: saving > uploading > disabledReason
  let hint: string | null = null;
  if (saving) hint = "저장 중...";
  else if (uploading) hint = "표지를 올리고 있어요. 끝나면 저장할 수 있어요.";
  else hint = disabledReason;

  const disabled = saving || uploading || disabledReason !== null;
  const hintId = "projects-form-save-hint";
  const saveLabel = mode === "new" ? "시작하기" : "저장하기";

  return (
    <div className="projects-form-action-bar">
      <div className="projects-form-action-left">
        <button
          type="button"
          className="projects-form-action-cancel"
          onClick={onCancel}
          disabled={saving}
        >
          취소
        </button>
      </div>
      <div className="projects-form-action-right">
        {showCloseButton && (
          <button
            type="button"
            className="projects-form-action-close-book"
            onClick={onCloseProject}
            disabled={saving}
          >
            <X size={13} strokeWidth={1.7} />
            책 닫기
          </button>
        )}
        <div className="projects-form-save-group">
          <button
            type="submit"
            className="projects-form-action-save"
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
          >
            <Save size={14} strokeWidth={1.8} />
            {saving ? "저장 중..." : saveLabel}
          </button>
          {hint && (
            <p id={hintId} className="projects-form-save-hint" role="status">
              {hint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
