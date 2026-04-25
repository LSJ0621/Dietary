// Meal 픽스처 빌더.

export type MealSlotLiteral = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface BuildMealInput {
  dailyEntryId: string;
  slot: MealSlotLiteral;
  foodName?: string | null;
  imagePath?: string | null;
  carbs?: number | null;
  protein?: number | null;
  fat?: number | null;
  calories?: number | null;
}

export function buildMeal(input: BuildMealInput) {
  return {
    dailyEntryId: input.dailyEntryId,
    slot: input.slot,
    foodName: input.foodName ?? null,
    imagePath: input.imagePath ?? null,
    carbs: input.carbs ?? null,
    protein: input.protein ?? null,
    fat: input.fat ?? null,
    calories: input.calories ?? null,
  };
}
