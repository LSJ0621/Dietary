// 02-project / 03-history(/{id}) / 04-book-preview 화면이 함께 사용하는 타입.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export const MEAL_SLOT_ORDER: MealSlot[] = [
  "breakfast",
  "lunch",
  "dinner",
  "snack",
];

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "아침",
  lunch: "점심",
  dinner: "저녁",
  snack: "간식",
};

// ERD 03-meal `Meal` 엔티티 미러 — 표시 필드 6종 (imagePath/foodName/carbs/protein/fat/calories)
export interface Meal {
  slot: MealSlot;
  imagePath: string | null;
  foodName: string | null;
  // 매크로 3종 (g 단위, 02-project §5.3.2)
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  // 칼로리 (kcal 단위, 별도 필드)
  calories: number | null;
}

// 단건 일일 기록 — `GET /projects/{id}/entries/{date}` 응답 미러
export interface DailyEntry {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  weight: number | null;
  reflection: string | null;
  // 4슬롯 항상 존재 (모두 null인 슬롯도 placeholder로 자리 유지 — §5.3.2)
  meals: Meal[];
}

// 활성/지정 프로젝트 — `GET /projects/active`, `GET /projects/{id}` 응답 미러
export interface Project {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  coverImagePath: string | null;
  status: "active" | "completed";
}

// 달력 마커 — `GET /projects/{id}/calendar?month=YYYY-MM` 응답 미러
export interface CalendarResponse {
  month: string; // YYYY-MM
  daysWithRecords: string[]; // YYYY-MM-DD[]
}

// 리스트 카드 — `GET /projects/{id}/entries?limit=31` 응답 항목
// 02-project §5.4 — 날짜·요일 / mealCount / 대표 이미지 / 회고 한 줄 + 대표 끼니명(BE-P1)
export interface EntryListItem {
  id: string;
  date: string; // YYYY-MM-DD
  weight: number | null;
  reflection: string | null;
  mealCount: number;
  // 대표 사진 — 첫 슬롯의 imagePath. 없으면 null.
  // (legacy — 카드는 점진적으로 firstMeal 사용 권장)
  firstMealImagePath: string | null;
  // BE-P1 / BE-H3 — slot 우선순위(아침→점심→저녁→간식)로 가장 빠른 슬롯 한 건.
  // 사진이 없는 카드도 음식명으로 의미 단서 확보. 모든 끼니 부재 시 null.
  firstMeal: {
    slot: MealSlot;
    imagePath: string | null;
    foodName: string | null;
  } | null;
}

export interface EntryListResponse {
  total: number;
  items: EntryListItem[];
}

// 02-project §5.3.2 — Meal 표시 필드 6종 중 하나라도 있는지.
// 슬롯 placeholder 판정·mealCount 계산·entry 유의미성 판정의 단일 진실.
// (이전엔 entry-detail-panel·meal-slot-card·entries.ts 3곳에 중복 정의돼 있었음)
export function isMealEmpty(meal: Meal): boolean {
  return (
    meal.imagePath === null &&
    meal.foodName === null &&
    meal.carbs === null &&
    meal.protein === null &&
    meal.fat === null &&
    meal.calories === null
  );
}

// 02-project §5.3.1 — entry가 "유의미한 데이터 하나라도" 가지고 있는지.
// weight·reflection·meals(채워진 슬롯) 중 하나라도 있으면 true.
// 모두 비어 있으면 false → EmptyDate 분기·달력 마커 미노출·리스트 카드 미노출의 단일 기준.
export function hasAnyEntryContent(entry: DailyEntry): boolean {
  if (entry.weight !== null) return true;
  if (entry.reflection !== null && entry.reflection.trim().length > 0) {
    return true;
  }
  return entry.meals.some((m) => !isMealEmpty(m));
}
