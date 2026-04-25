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
 */
export interface DailyEntrySummaryDto {
  id: string;
  date: string;
  weight: number | null;
  reflection: string | null;
  mealCount: number;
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
 * 목록 항목 매퍼 — Prisma findMany({ include: { _count: { select: { meals: ... } } } }) 결과 기준.
 */
export function toDailyEntrySummary(
  entry: DailyEntry & { _count: { meals: number } },
): DailyEntrySummaryDto {
  return {
    id: entry.id,
    date: formatDateOnly(entry.date),
    weight: entry.weight,
    reflection: entry.reflection,
    mealCount: entry._count.meals,
  };
}
