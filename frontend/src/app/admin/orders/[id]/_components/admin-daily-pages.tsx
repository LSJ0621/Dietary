"use client";

// 09-admin §5.8 — 일일 페이지 전체 (관리자 시점만 노출).
// 펼침/접힘 토글 (기본 접힘 — 길이 부담). 펼치면 dailyPages[] 전체.
// 각 페이지: 날짜·체중·회고 + 끼니 4슬롯(사진 thumb·음식명·매크로 4종·칼로리).
// 사진 클릭 → 부모(admin-order-shell)가 라이트박스 띄움.
//
// 본 컴포넌트는 04-book의 DailyPage를 직접 재사용하지 않는다 — 04는 "책 본문" 메타포이고
// 본 화면은 "운영자 검토 리스트"라 정보 밀도/스타일이 다르다. 끼니 카드는 작은 thumb + 매크로 인라인.

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { AdminDailyPage } from "@/lib/types/admin";
import type { Meal, MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_LABEL, MEAL_SLOT_ORDER } from "@/lib/types/project";
import { imageUrl } from "@/lib/imageUrl";
import { formatDateLong } from "@/lib/format";

interface Props {
  dailyPages: AdminDailyPage[];
  onPhotoClick: (date: string, slot: MealSlot) => void;
}

export function AdminDailyPages({ dailyPages, onPhotoClick }: Props) {
  // 기본 접힘 — 명세 §5.8.
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="diet-admin-daily-card" aria-label="일일 페이지">
      <header className="diet-admin-card-head">
        <h3>일일 페이지 전체 ({dailyPages.length}일)</h3>
        <button
          type="button"
          className="diet-admin-daily-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls="diet-admin-daily-list"
        >
          {expanded ? (
            <>
              접기
              <ChevronUp size={14} strokeWidth={1.7} />
            </>
          ) : (
            <>
              펼쳐서 보기
              <ChevronDown size={14} strokeWidth={1.7} />
            </>
          )}
        </button>
      </header>

      {expanded && (
        <ol
          id="diet-admin-daily-list"
          className="diet-admin-daily-list"
          aria-label={`총 ${dailyPages.length}일의 기록`}
        >
          {dailyPages.map((page) => (
            <DailyPageRow
              key={page.date}
              page={page}
              onPhotoClick={(slot) => onPhotoClick(page.date, slot)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

interface RowProps {
  page: AdminDailyPage;
  onPhotoClick: (slot: MealSlot) => void;
}

function DailyPageRow({ page, onPhotoClick }: RowProps) {
  return (
    <li className="diet-admin-daily-row">
      <header className="diet-admin-daily-row-head">
        <h4 className="diet-admin-daily-date">{formatDateLong(page.date)}</h4>
        <div className="diet-admin-daily-meta tabular-nums">
          {page.weight !== null && (
            <span className="diet-admin-daily-weight">
              체중 {page.weight.toFixed(1)}kg
            </span>
          )}
        </div>
      </header>
      {page.reflection && (
        <p className="diet-admin-daily-reflection">{page.reflection}</p>
      )}
      <ul className="diet-admin-daily-meals">
        {MEAL_SLOT_ORDER.map((slot) => (
          <MealRow
            key={slot}
            slot={slot}
            meal={page.meals[slot]}
            onPhotoClick={() => onPhotoClick(slot)}
          />
        ))}
      </ul>
    </li>
  );
}

interface MealRowProps {
  slot: MealSlot;
  meal: Meal | null;
  onPhotoClick: () => void;
}

function MealRow({ slot, meal, onPhotoClick }: MealRowProps) {
  if (!meal) {
    return (
      <li className="diet-admin-meal-row is-empty">
        <span className="diet-admin-meal-slot">{MEAL_SLOT_LABEL[slot]}</span>
        <span className="diet-admin-meal-empty">비어 있어요</span>
      </li>
    );
  }
  // 02-project A4 회귀 방지 패턴 — null이면 placeholder, 좁힘 변수.
  const img = imageUrl(meal.imagePath);
  return (
    <li className="diet-admin-meal-row">
      <span className="diet-admin-meal-slot">{MEAL_SLOT_LABEL[slot]}</span>
      <div className="diet-admin-meal-thumb-wrap">
        {img ? (
          <button
            type="button"
            className="diet-admin-meal-thumb"
            onClick={onPhotoClick}
            aria-label={`${MEAL_SLOT_LABEL[slot]} 사진 크게 보기${meal.foodName ? ` — ${meal.foodName}` : ""}`}
          >
            <Image
              src={img}
              alt={meal.foodName ?? `${MEAL_SLOT_LABEL[slot]} 사진`}
              width={64}
              height={64}
              sizes="64px"
            />
          </button>
        ) : (
          <div className="diet-admin-meal-thumb-empty" aria-hidden="true" />
        )}
      </div>
      <div className="diet-admin-meal-text">
        <span className="diet-admin-meal-name">{meal.foodName ?? "—"}</span>
        <span className="diet-admin-meal-macros tabular-nums">
          탄 {macro(meal.carbs)}g · 단 {macro(meal.protein)}g · 지 {macro(meal.fat)}g · {meal.calories === null ? "—" : `${meal.calories}kcal`}
        </span>
      </div>
    </li>
  );
}

function macro(v: number | null): string {
  return v === null ? "—" : String(v);
}
