"use client";

// 05-entry §5.2 사진 업로드 — 드래그앤드롭 + 파일 선택 + 즉시 업로드 + 진행 표시 + 실패 재시도.
// §9 접근성: <input type="file"> 시맨틱 그대로 + dropzone도 키보드 포커스 진입(Enter→파일 선택).

import { useCallback, useId, useState } from "react";
import Image from "next/image";
import { ImageUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { MealSlot } from "@/lib/types/project";
import { uploadMealImage } from "@/lib/api/entry";
import { imageUrl } from "@/lib/imageUrl";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024; // 10MB

interface Props {
  projectId: string;
  date: string;
  slot: MealSlot;
  slotLabel: string;
  imagePath: string | null;
  onUploaded: (imagePath: string) => void;
  onRemoved: () => void;
  onUploadingChange: (uploading: boolean) => void;
}

type UploadState =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "error"; message: string; retryFile: File | null };

export function PhotoUploader({
  projectId,
  date,
  slot,
  slotLabel,
  imagePath,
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
        const res = await uploadMealImage(projectId, date, slot, file);
        onUploaded(res.imagePath);
        setState({ kind: "idle" });
      } catch {
        setState({
          kind: "error",
          message: "사진 올리기에 실패했어요. 다시 시도해 주세요.",
          retryFile: file,
        });
      } finally {
        onUploadingChange(false);
      }
    },
    [projectId, date, slot, validate, onUploaded, onUploadingChange],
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
      <div className="diet-entry-photo">
        <div className="diet-entry-photo-preview">
          <Image
            src={previewUrl}
            alt={`${slotLabel} 사진`}
            width={320}
            height={213}
            sizes="(max-width: 768px) 100vw, 320px"
            className="diet-entry-photo-img"
          />
        </div>
        <button
          type="button"
          className="diet-entry-photo-remove"
          onClick={onRemoved}
          aria-label="사진 제거"
        >
          <Trash2 size={12} strokeWidth={1.7} />
          사진 제거
        </button>
      </div>
    );
  }

  return (
    <div className="diet-entry-photo">
      {/* dropzone 자체를 <label htmlFor>로 — 클릭이 자동으로 file input을 연다.
          input은 sr-only지만 포커스 가능. label은 :focus-within으로 input 포커스 시 outline.
          기존 div + role="button" + tabIndex 우회를 제거해 SR이 표준 file input 발화 사용. */}
      <label
        htmlFor={inputId}
        className={
          dragOver
            ? "diet-entry-photo-drop is-dragover"
            : "diet-entry-photo-drop"
        }
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {state.kind === "uploading" ? (
          <div className="diet-entry-photo-uploading" aria-live="polite">
            <Loader2
              size={20}
              strokeWidth={1.8}
              className="diet-entry-photo-spinner"
            />
            <span>올리는 중...</span>
          </div>
        ) : (
          <>
            <ImageUp size={22} strokeWidth={1.5} aria-hidden="true" />
            <span className="diet-entry-photo-label">
              {slotLabel} 사진 끌어다 놓거나 눌러 선택
            </span>
            <span className="diet-entry-photo-hint">
              JPG·PNG·WebP · 최대 10MB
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
        <div className="diet-entry-photo-error" role="alert">
          <span>{state.message}</span>
          {state.retryFile && (
            <button
              type="button"
              className="diet-entry-photo-retry"
              onClick={() => state.retryFile && void upload(state.retryFile)}
            >
              <RefreshCw size={12} strokeWidth={1.7} />
              다시
            </button>
          )}
        </div>
      )}
    </div>
  );
}
