// 04-book-preview 사진 라이트박스 (§5.3.2).
// shadcn Dialog 위에 풀스크린 이미지 + 좌우 화살표 + 키보드 ←/→ + 모바일 스와이프.
// 페이지 경계 넘어 사진 순회 — 풀은 부모가 만들어 props로 흘려줌.

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { imageUrl } from "@/lib/imageUrl";
import { formatDateLong } from "@/lib/format";
import { MEAL_SLOT_LABEL, type MealSlot } from "@/lib/types/project";

// 라이트박스가 표시할 사진 1장의 정보
export interface LightboxPhoto {
  date: string;
  slot: MealSlot;
  imagePath: string;
  foodName: string | null;
}

interface Props {
  photos: LightboxPhoto[];
  // -1이면 닫힘. 0~photos.length-1이면 그 인덱스 표시.
  index: number;
  onClose: () => void;
  onIndexChange: (next: number) => void;
}

export function Lightbox({ photos, index, onClose, onIndexChange }: Props) {
  const open = index >= 0 && photos.length > 0;
  const photo = open ? photos[index] : null;

  // 키보드 ←/→ — DialogContent에 onKeyDown 한 경로로만 부착.
  // 1라운드 보강 시점엔 base-ui Dialog가 keydown을 가로챌까 우려해 window capture를 함께 깔았으나,
  // 실측 결과 두 경로 모두 발화해 한 키 입력에 ±2 점프(2라운드 B2 회귀)가 발생.
  // base-ui DialogContent의 onKeyDown만으로 충분히 도달하므로 단일 경로로 정리.
  const onDialogKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
      if (e.key === "ArrowRight" && index < photos.length - 1)
        onIndexChange(index + 1);
    },
    [index, photos.length, onIndexChange],
  );

  // 모바일 스와이프 — 가로 거리 60px 이상이면 인덱스 이동
  const touchStartX = useRef<number | null>(null);
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);
  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (touchStartX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      if (Math.abs(dx) > 60) {
        if (dx > 0 && index > 0) onIndexChange(index - 1);
        if (dx < 0 && index < photos.length - 1) onIndexChange(index + 1);
      }
      touchStartX.current = null;
    },
    [index, photos.length, onIndexChange],
  );

  // 라이트박스 닫힘 시 사진 src를 next/image가 잠깐 들고 있어도 부담 없도록 hook 정리
  const [imgError, setImgError] = useState(false);
  useEffect(() => {
    setImgError(false);
  }, [index]);

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent
        className="diet-book-lightbox"
        showCloseButton={false}
        onKeyDown={onDialogKeyDown}
        aria-label={
          photo
            ? `${formatDateLong(photo.date)} ${MEAL_SLOT_LABEL[photo.slot]} 사진`
            : "사진"
        }
      >
        <DialogTitle className="sr-only">
          {photo
            ? `${photo.date} ${MEAL_SLOT_LABEL[photo.slot]} 사진`
            : "사진"}
        </DialogTitle>

        {photo && (() => {
          // 02-project A4 회귀 방지 — `imageUrl(...) ?? ""` 안티패턴 금지.
          // imageUrl()이 null이면 next/image src가 빈 문자열이 되는 사고를 좁힘 변수로 차단.
          const src = imageUrl(photo.imagePath);
          return (
            <div
              className="diet-book-lightbox-stage"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
            >
              {src && !imgError ? (
                <Image
                  src={src}
                  alt={photo.foodName ?? `${MEAL_SLOT_LABEL[photo.slot]} 사진`}
                  width={1200}
                  height={900}
                  className="diet-book-lightbox-img"
                  sizes="100vw"
                  priority
                  onError={() => setImgError(true)}
                />
              ) : (
                <p className="diet-book-lightbox-error">
                  사진을 불러오지 못했어요.
                </p>
              )}

              <div className="diet-book-lightbox-caption">
                <strong>
                  {formatDateLong(photo.date)} · {MEAL_SLOT_LABEL[photo.slot]}
                </strong>
                {photo.foodName && <span>{photo.foodName}</span>}
              </div>
            </div>
          );
        })()}

        <button
          type="button"
          className="diet-book-lightbox-close"
          onClick={onClose}
          aria-label="라이트박스 닫기"
        >
          <X size={20} strokeWidth={1.7} />
        </button>

        {index > 0 && (
          <button
            type="button"
            className="diet-book-lightbox-arrow left"
            onClick={() => onIndexChange(index - 1)}
            aria-label="이전 사진"
          >
            <ChevronLeft size={24} strokeWidth={1.7} />
          </button>
        )}
        {index < photos.length - 1 && (
          <button
            type="button"
            className="diet-book-lightbox-arrow right"
            onClick={() => onIndexChange(index + 1)}
            aria-label="다음 사진"
          >
            <ChevronRight size={24} strokeWidth={1.7} />
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
