import { DailyEntry, Meal, MealSlot } from '@prisma/client';

/**
 * docs/api/02-daily-entry.md §"응답 스키마 — Meal" 와 1:1.
 * dailyEntryId·deletedAt·createdAt·updatedAt 은 응답에서 제외.
 */
export interface MealResponseDto {
  id: string;
  slot: MealSlot;
  imagePath: string | null;
  foodName: string | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
}

/**
 * docs/api/02-daily-entry.md §"응답 스키마 — DailyEntry" 와 1:1.
 * 본 자원에 한해 updatedAt 노출 (README §3.2 예외).
 * deletedAt 은 항상 제외.
 */
export interface DailyEntryResponseDto {
  id: string;
  projectId: string;
  date: string;
  weight: number | null;
  reflection: string | null;
  meals: MealResponseDto[];
  createdAt: string;
  updatedAt: string;
}

/**
 * 목록 응답 항목 — meals 본문 대신 mealCount 만 노출 (페이로드 절감, §2 노트).
 *
 * BE-H3 / BE-P1 — 대표 끼니 정보(firstMeal). slot 우선순위(아침→점심→저녁→간식) 로
 * 가장 빠른 슬롯을 골라 imagePath/foodName/slot 을 함께 반환. 두 화면(01-home §5.A.3,
 * 02-project §5.4) 의 카드가 placeholder 만 표시하던 한계를 한 번에 해소.
 *
 * 모든 끼니가 부재면 null. 표시 필드(imagePath/foodName) 둘 다 null 인 슬롯도
 * 후보가 될 수 있으나 실제 화면에선 placeholder 와 동일하게 처리됨 (FE 매퍼 책임).
 */
export interface DailyEntrySummaryDto {
  id: string;
  date: string;
  weight: number | null;
  reflection: string | null;
  mealCount: number;
  firstMeal: {
    slot: MealSlot;
    imagePath: string | null;
    foodName: string | null;
  } | null;
}

/**
 * Prisma DailyEntry(@db.Date) → 'YYYY-MM-DD' 변환.
 * Project 도메인의 formatDateOnly 와 동일 규약 — UTC 자정 toISOString 슬라이스.
 */
export function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Prisma Meal → 응답 DTO 매퍼.
 */
export function toMealResponse(m: Meal): MealResponseDto {
  return {
    id: m.id,
    slot: m.slot,
    imagePath: m.imagePath,
    foodName: m.foodName,
    carbs: m.carbs,
    protein: m.protein,
    fat: m.fat,
    calories: m.calories,
  };
}

/**
 * Prisma DailyEntry(+meals) → 응답 DTO 매퍼.
 * meals 배열은 service 가 deletedAt:null 로 필터링한 활성 끼니만 include 했다고 가정한다.
 */
export function toDailyEntryResponse(
  entry: DailyEntry & { meals: Meal[] },
): DailyEntryResponseDto {
  return {
    id: entry.id,
    projectId: entry.projectId,
    date: formatDateOnly(entry.date),
    weight: entry.weight,
    reflection: entry.reflection,
    meals: entry.meals.map(toMealResponse),
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

/**
 * 목록 항목 매퍼 — Prisma findMany({ include: { _count, meals: ... } }) 결과 기준.
 *
 * meals 은 service 가 활성(deletedAt:null) + slot 우선순위(asc — Prisma enum 정의 순서:
 * breakfast→lunch→dinner→snack) 로 정렬해 1건만 take 했다고 가정한다.
 * 정렬·필터링을 매퍼가 또 하지 않는 이유: service 단위 spec 이 호출 옵션을 검증하기 위함.
 */
export function toDailyEntrySummary(
  entry: DailyEntry & {
    _count: { meals: number };
    meals: Pick<Meal, 'slot' | 'imagePath' | 'foodName'>[];
  },
): DailyEntrySummaryDto {
  const first = entry.meals[0] ?? null;
  return {
    id: entry.id,
    date: formatDateOnly(entry.date),
    weight: entry.weight,
    reflection: entry.reflection,
    mealCount: entry._count.meals,
    firstMeal: first
      ? {
          slot: first.slot,
          imagePath: first.imagePath,
          foodName: first.foodName,
        }
      : null,
  };
}
