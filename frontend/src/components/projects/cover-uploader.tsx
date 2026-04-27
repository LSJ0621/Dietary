"use client";

// 06-projects-form §5.2 — 표지 업로드 카드.
// 05-entry PhotoUploader를 그대로 답습 + **비율만 4:5**로 변형 (책 표지 모양).
// 즉시 업로드 → coverImagePath 폼 상태에 저장. 제거 클릭 시 null.
//
// §9 접근성: <input type="file"> 시맨틱 + <label htmlFor> + dropzone도 키보드 진입.

import { useCallback, useId, useState } from "react";
import Image from "next/image";
import { ImageUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { uploadCoverImage } from "@/lib/api/project";
import { imageUrl } from "@/lib/imageUrl";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024; // 10MB

interface Props {
  imagePath: string | null;
  // 미리보기 alt에 들어갈 책 이름. 빈 값/미입력이면 일반 안내로 fallback.
  // 시각 장애 사용자가 책마다 표지를 구별할 수 있도록 동적 alt 제공.
  name?: string;
  onUploaded: (imagePath: string) => void;
  onRemoved: () => void;
  onUploadingChange: (uploading: boolean) => void;
}

type UploadState =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "error"; message: string; retryFile: File | null };

export function CoverUploader({
  imagePath,
  name,
  onUploaded,
  onRemoved,
  onUploadingChange,
}: Props) {
  const inputId = useId();
  const [state, setState] = useState<UploadState>({ kind: "idle" });
  const [dragOver, setDragOver] = useState(false);

  const validate = useCallback((file: File): string | null => {
    if (!ACCEPTED.includes(file.type)) {
      return "JPG·PNG·WebP만 올릴 수 있어요.";
    }
    if (file.size > MAX_BYTES) {
      return "파일이 10MB를 넘어요.";
    }
    return null;
  }, []);

  const upload = useCallback(
    async (file: File) => {
      const err = validate(file);
      if (err) {
        setState({ kind: "error", message: err, retryFile: null });
        return;
      }
      setState({ kind: "uploading" });
      onUploadingChange(true);
      try {
        const res = await uploadCoverImage(file);
        onUploaded(res.coverImagePath);
        setState({ kind: "idle" });
      } catch {
        setState({
          kind: "error",
          message: "표지 올리기에 실패했어요. 다시 시도해 주세요.",
          retryFile: file,
        });
      } finally {
        onUploadingChange(false);
      }
    },
    [validate, onUploaded, onUploadingChange],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) void upload(f);
    // 같은 파일 재선택 가능하도록 input 값 초기화
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void upload(f);
  };

  const previewUrl = imageUrl(imagePath);

  // 미리보기가 있는 경우 — 카드 안에 이미지 + 제거 버튼.
  if (previewUrl && state.kind !== "uploading") {
    return (
      <div className="projects-form-cover">
        <div className="projects-form-cover-preview">
          <Image
            src={previewUrl}
            alt={name?.trim() ? `${name.trim()} 책 표지` : "책 표지"}
            width={320}
            height={400}
            sizes="(max-width: 768px) 100vw, 320px"
            className="projects-form-cover-img"
          />
        </div>
        <button
          type="button"
          className="projects-form-cover-remove"
          onClick={onRemoved}
          aria-label="표지 제거"
        >
          <Trash2 size={12} strokeWidth={1.7} />
          표지 제거
        </button>
      </div>
    );
  }

  return (
    <div className="projects-form-cover">
      <label
        htmlFor={inputId}
        className={
          dragOver
            ? "projects-form-cover-drop is-dragover"
            : "projects-form-cover-drop"
        }
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {state.kind === "uploading" ? (
          <div className="projects-form-cover-uploading" aria-live="polite">
            <Loader2
              size={20}
              strokeWidth={1.8}
              className="projects-form-cover-spinner"
            />
            <span>올리는 중...</span>
          </div>
        ) : (
          <>
            <ImageUp size={24} strokeWidth={1.5} aria-hidden="true" />
            <span className="projects-form-cover-label">
              표지를 골라 주세요. 책의 첫 인상이 되어요.
            </span>
            <span className="projects-form-cover-hint">
              JPG·PNG·WebP · 최대 10MB · 4:5 비율 권장
            </span>
          </>
        )}
      </label>

      <input
        id={inputId}
        type="file"
        accept={ACCEPTED.join(",")}
        className="sr-only"
        onChange={handleFileChange}
      />

      {state.kind === "error" && (
        <div className="projects-form-cover-error" role="alert">
          <span>{state.message}</span>
          {state.retryFile && (
            <button
              type="button"
              className="projects-form-cover-retry"
              onClick={() => state.retryFile && void upload(state.retryFile)}
            >
              <RefreshCw size={12} strokeWidth={1.7} />
              다시 시도
            </button>
          )}
        </div>
      )}
    </div>
  );
}
