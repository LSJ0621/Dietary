import Image from "next/image";
import { Coffee, Cookie, Soup, UtensilsCrossed } from "lucide-react";
import type { Meal, MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_LABEL, isMealEmpty } from "@/lib/types/project";
import { imageUrl } from "@/lib/imageUrl";

// 02-project §5.3.2 — 끼니 4슬롯 표시 카드.
// 04-book에서도 재사용 후보 → 도메인 컴포넌트(`components/project/`)로 둠.
// 슬롯 자체는 항상 4개 노출. 모든 표시 필드 null이면 placeholder + "비어 있어요".

interface Props {
  meal: Meal;
}

const SLOT_ICON: Record<MealSlot, typeof Coffee> = {
  breakfast: Coffee,
  lunch: UtensilsCrossed,
  dinner: Soup,
  snack: Cookie,
};

export function MealSlotCard({ meal }: Props) {
  const Icon = SLOT_ICON[meal.slot];
  const label = MEAL_SLOT_LABEL[meal.slot];
  const empty = isMealEmpty(meal);
  const img = imageUrl(meal.imagePath);

  return (
    <section
      className={
        empty
          ? "diet-meal-slot is-empty"
          : "diet-meal-slot"
      }
      aria-label={label}
    >
      <header className="diet-meal-slot-head">
        <Icon size={13} strokeWidth={1.7} />
        {/* 끼니 슬롯명 — 페이지 헤딩 위계: h1 SiteHeader > h2 ProjectSummary > h3 패널 날짜 > h4 슬롯.
            시각은 작은 라벨로 유지하기 위해 클래스로 폰트 reset. */}
        <h4 className="diet-meal-slot-label">{label}</h4>
      </header>

      {empty ? (
        <div className="diet-meal-slot-empty">
          <span>비어 있어요</span>
        </div>
      ) : (
        <>
          <div className="diet-meal-slot-image">
            {img ? (
              <Image
                src={img}
                /* alt fallback — 음식 사진은 본문 콘텐츠. foodName이 없으면 슬롯명으로 대체.
                   빈 alt는 장식용 의도일 때만 허용. */
                alt={meal.foodName ?? `${label} 사진`}
                width={240}
                height={180}
                sizes="(max-width: 768px) 50vw, 220px"
              />
            ) : (
              <div
                className="diet-meal-slot-placeholder"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="diet-meal-slot-body">
            <strong className="diet-meal-slot-name">
              {meal.foodName ?? "—"}
            </strong>
            <p className="diet-meal-slot-macros">
              <span>탄수 {fmtMacro(meal.carbs)}</span>
              <span aria-hidden="true">·</span>
              <span>단백 {fmtMacro(meal.protein)}</span>
              <span aria-hidden="true">·</span>
              <span>지방 {fmtMacro(meal.fat)}</span>
            </p>
            <p className="diet-meal-slot-cal">
              {meal.calories === null ? "— kcal" : `${meal.calories} kcal`}
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function fmtMacro(v: number | null): string {
  if (v === null) return "—";
  return `${v}g`;
}
