// 05-entry §6 사진 업로드 mock.
// 실제 백엔드 붙기 전엔 200ms 딜레이 후 Unsplash 풀 중 한 장의 URL 반환.
// 슬롯·파일 시드를 결합해 결정 가능 (같은 슬롯·같은 파일명이면 같은 사진 — 시각적 안정).

import type { MealSlot } from "@/lib/types/project";
import type { MealImageUploadResponse } from "@/lib/types/entry-form";
import { MOCK_FOOD_PHOTOS } from "./images";

const SLOT_OFFSET: Record<MealSlot, number> = {
  breakfast: 0,
  lunch: 5,
  dinner: 10,
  snack: 15,
};

// 파일명·크기로부터 시드 계산 — Math.random 회피(테스트·재현성).
function seedFromFile(file: File): number {
  let s = 0;
  for (let i = 0; i < file.name.length; i++) {
    s = (s * 31 + file.name.charCodeAt(i)) >>> 0;
  }
  s += file.size;
  return s;
}

// 의도적인 실패 시뮬: 파일명에 "fail" 포함 시 throw (재시도 동작 검증용).
export async function uploadMockMealImage(
  slot: MealSlot,
  file: File,
): Promise<MealImageUploadResponse> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (file.name.toLowerCase().includes("fail")) {
    throw new Error("MOCK_UPLOAD_FAILED");
  }
  const seed = seedFromFile(file) + SLOT_OFFSET[slot];
  const idx = ((seed % MOCK_FOOD_PHOTOS.length) + MOCK_FOOD_PHOTOS.length) %
    MOCK_FOOD_PHOTOS.length;
  return { imagePath: MOCK_FOOD_PHOTOS[idx] };
}
