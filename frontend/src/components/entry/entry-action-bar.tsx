// 05-entry §5.4 — 액션 바.
// 취소(항상) / 삭제(EditEntry만) / 저장하기(항상, type=submit).
// 빈 기록 클라이언트 검증 시 저장 disabled + aria-describedby로 안내 연결(§5.5).
// 부모(EntryFormShell)가 <form>이라 저장은 onClick 대신 form submit 경로로 흐른다.

import { Save, Trash2 } from "lucide-react";

interface Props {
  mode: "new" | "edit";
  saving: boolean;
  // 클라이언트 빈 기록 검증 결과 — true면 저장 disabled
  isEmpty: boolean;
  // 사진 업로드 진행 중이면 저장 대기 (§5.4)
  uploadingCount: number;
  onCancel: () => void;
  onDelete: () => void;
}

export function EntryActionBar({
  mode,
  saving,
  isEmpty,
  uploadingCount,
  onCancel,
  onDelete,
}: Props) {
  const disabled = saving || isEmpty || uploadingCount > 0;
  const hintId = "entry-save-hint";

  // 사용자에게 보여줄 disabled 사유는 우선순위가 있음 — saving > 업로드 대기 > 빈 기록.
  let hint: string | null = null;
  if (saving) hint = "저장 중...";
  else if (uploadingCount > 0)
    hint = "사진을 올리고 있어요. 끝나면 저장할 수 있어요.";
  else if (isEmpty)
    hint = "한 줄이라도 채워보세요. 모두 비워둔 채로는 남길 수 없어요.";

  return (
    <div className="diet-entry-action-bar">
      <div className="diet-entry-action-bar-left">
        <button
          type="button"
          className="diet-entry-action-cancel"
          onClick={onCancel}
          disabled={saving}
        >
          취소
        </button>
      </div>
      <div className="diet-entry-action-bar-right">
        {mode === "edit" && (
          <button
            type="button"
            className="diet-entry-action-delete"
            onClick={onDelete}
            disabled={saving}
          >
            <Trash2 size={13} strokeWidth={1.7} />
            삭제
          </button>
        )}
        <div className="diet-entry-save-group">
          <button
            type="submit"
            className="diet-entry-action-save"
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
          >
            <Save size={14} strokeWidth={1.8} />
            {saving ? "저장 중..." : "저장하기"}
          </button>
          {hint && (
            <p
              id={hintId}
              className="diet-entry-save-hint"
              role="status"
            >
              {hint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
