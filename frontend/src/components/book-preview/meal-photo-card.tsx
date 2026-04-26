"use client";

// 04-book-preview 일일 페이지의 끼니 사진 카드.
// 02-project meal-slot-card와 책임이 다르다 — 이쪽은 "사진 위주, 매크로는 호버 오버레이".
// 책 메타포가 1순위(§5.3.1).
//
// - 데스크탑(≥768px): 사진 + 음식명만. 사진 hover 시 옅은 오버레이로 매크로/칼로리.
// - 모바일(<768px): 사진 + 음식명 + 카드 하단 캡션으로 매크로/칼로리 항상 표시 (§5.3.1).
// - 사진 클릭/탭: 라이트박스 (호버 ≠ 클릭 책임 분리).
// - 빈 슬롯: §5.3.3 — placeholder + "비어 있어요". 02-project와 정의 통일(isMealEmpty).

import Image from "next/image";
import { Coffee, Cookie, Soup, UtensilsCrossed } from "lucide-react";
import type { Meal, MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_LABEL } from "@/lib/types/project";
import { imageUrl } from "@/lib/imageUrl";

interface Props {
  slot: MealSlot;
  // null = 빈 슬롯 (§5.3.3). 02-project meal-slot-card는 Meal 객체로 받아 isMealEmpty로 판정하지만,
  // 본 응답(book-preview.ts mealsToSnapshot)에서 이미 null로 정규화돼 옴.
  meal: Meal | null;
  // 사진 클릭 시 라이트박스 — 인덱스를 끌어올림 (페이지 전체 사진 풀에서의 위치)
  onPhotoClick?: () => void;
}

const SLOT_ICON: Record<MealSlot, typeof Coffee> = {
  breakfast: Coffee,
  lunch: UtensilsCrossed,
  dinner: Soup,
  snack: Cookie,
};

export function MealPhotoCard({ slot, meal, onPhotoClick }: Props) {
  const Icon = SLOT_ICON[slot];
  const label = MEAL_SLOT_LABEL[slot];

  if (!meal) {
    return (
      <section className="diet-book-meal is-empty" aria-label={label}>
        <header className="diet-book-meal-head">
          <Icon size={12} strokeWidth={1.7} />
          <h4 className="diet-book-meal-label">{label}</h4>
        </header>
        <div className="diet-book-meal-empty">
          <span>비어 있어요</span>
        </div>
      </section>
    );
  }

  const img = imageUrl(meal.imagePath);
  const macroLine = formatMacroLine(meal);

  return (
    <section className="diet-book-meal" aria-label={label}>
      <header className="diet-book-meal-head">
        <Icon size={12} strokeWidth={1.7} />
        <h4 className="diet-book-meal-label">{label}</h4>
      </header>
      <button
        type="button"
        className="diet-book-meal-photo"
        onClick={onPhotoClick}
        aria-label={`${label} 사진 크게 보기${meal.foodName ? ` — ${meal.foodName}` : ""}`}
      >
        {img ? (
          <Image
            src={img}
            alt={meal.foodName ?? `${label} 사진`}
            width={240}
            height={160}
            sizes="(max-width: 768px) 50vw, 220px"
          />
        ) : (
          <div className="diet-book-meal-placeholder" aria-hidden="true" />
        )}
        {/* 데스크탑 호버 오버레이 — 매크로/칼로리.
            CSS의 hover로 표시. 모바일에서는 :hover가 sticky라 :hover 스타일을 mobile에서 끄고,
            아래 .diet-book-meal-caption(모바일 전용 항상 표시)으로 대체. */}
        <span className="diet-book-meal-overlay" aria-hidden="true">
          {macroLine}
        </span>
      </button>
      <div className="diet-book-meal-body">
        <strong className="diet-book-meal-name">
          {meal.foodName ?? "—"}
        </strong>
        {/* 모바일에서는 항상 표시. 데스크탑에서는 CSS로 숨김. */}
        <p className="diet-book-meal-caption">{macroLine}</p>
      </div>
    </section>
  );
}

// "탄수 60g · 단백 20g · 지방 12.5g · 480kcal"
function formatMacroLine(meal: Meal): string {
  const macro = (label: string, v: number | null, unit: string) =>
    v === null ? `${label} —` : `${label} ${v}${unit}`;
  return [
    macro("탄수", meal.carbs, "g"),
    macro("단백", meal.protein, "g"),
    macro("지방", meal.fat, "g"),
    meal.calories === null ? "— kcal" : `${meal.calories} kcal`,
  ].join(" · ");
}
