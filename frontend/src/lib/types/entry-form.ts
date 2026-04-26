// 05-entry — 일일 기록 작성·편집 폼 전용 타입.
// project.ts의 DailyEntry/Meal과 분리: 폼 단계에선 모든 필드 nullable이며,
// 슬롯은 항상 4개 정확히 존재(빈 슬롯도 placeholder로 자리 유지).

import type { Meal, MealSlot } from "@/lib/types/project";

// 폼 한 행 = 한 슬롯. project.ts의 Meal과 동형이지만 의미가 "입력 중 상태"라 별도 타입.
export type MealFormValue = Meal;

// 폼 전체 값 — RHF/useState 어느 쪽이든 동일 모양으로 다룬다.
export interface EntryFormValues {
  weight: number | null;
  reflection: string;
  // 항상 길이 4, 순서는 MEAL_SLOT_ORDER (breakfast/lunch/dinner/snack).
  meals: MealFormValue[];
}

// `PUT /projects/{id}/entries/{date}` 요청 본문.
// 빈 슬롯은 서버 전송에서 제외(02-daily-entry §1 cascade soft delete).
export interface EntryFormBody {
  weight: number | null;
  reflection: string | null;
  meals: Array<{
    slot: MealSlot;
    imagePath: string | null;
    foodName: string | null;
    carbs: number | null;
    protein: number | null;
    fat: number | null;
    calories: number | null;
  }>;
}

// `POST /projects/{id}/entries/{date}/meals/{slot}/image` 응답 미러.
export interface MealImageUploadResponse {
  imagePath: string;
}

// 빈 슬롯 — 모든 필드 null인 단일 슬롯 (placeholder).
export function emptyMeal(slot: MealSlot): MealFormValue {
  return {
    slot,
    imagePath: null,
    foodName: null,
    carbs: null,
    protein: null,
    fat: null,
    calories: null,
  };
}
