// 02-project / 04-book-preview에서 사용하는 일일 기록 mock.
// 결손 패턴을 의도적으로 다양화해 빈 슬롯 placeholder·EmptyDate 분기까지 검증.

import type { DailyEntry, Meal, MealSlot } from "@/lib/types/project";
import { hasAnyEntryContent, isMealEmpty, MEAL_SLOT_ORDER } from "@/lib/types/project";
import { pickFoodPhoto } from "./images";

const PROJECT_ID = "mock-project-active-001";

// 결정 가능한 mock 생성기 — 같은 입력엔 항상 같은 출력
// (Math.random 사용 X — 새로고침마다 데이터가 달라지면 캘린더 마커와 어긋남)
function seedFromDate(iso: string): number {
  // YYYY-MM-DD → 정수 시드
  const [y, m, d] = iso.split("-").map(Number);
  return y * 10000 + m * 100 + d;
}

// 한국 음식 이름 풀 — 슬롯·시드로 회전.
const FOOD_NAMES_BY_SLOT: Record<MealSlot, string[]> = {
  breakfast: ["오트밀 한 그릇", "토스트와 계란", "그릭 요거트 보울", "두유 스무디", "사과 한 알"],
  lunch: ["닭가슴살 샐러드", "현미 김밥", "참치 비빔밥", "두부 김치", "냉면 한 그릇"],
  dinner: ["김치찌개", "연어 스테이크", "닭갈비", "쌀국수", "야채 카레"],
  snack: ["방울토마토", "프로틴 바", "삶은 달걀", "아몬드 한 줌", "그릭 요거트"],
};

function pickFoodName(slot: MealSlot, seed: number): string {
  const pool = FOOD_NAMES_BY_SLOT[slot];
  const idx = ((seed % pool.length) + pool.length) % pool.length;
  return pool[idx];
}

// 매크로 — 슬롯별 적당한 범위 내 결정 가능한 값.
function buildMacros(
  slot: MealSlot,
  seed: number,
): Pick<Meal, "carbs" | "protein" | "fat" | "calories"> {
  const base = {
    breakfast: { c: 35, p: 18, f: 9, cal: 290 },
    lunch: { c: 60, p: 32, f: 14, cal: 520 },
    dinner: { c: 55, p: 38, f: 18, cal: 580 },
    snack: { c: 12, p: 6, f: 4, cal: 110 },
  }[slot];
  // 시드 기반 ±15% 흔들림 (현실감)
  const wiggle = ((seed % 7) - 3) / 100; // -0.03 ~ +0.03
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return {
    carbs: round1(base.c * (1 + wiggle * 5)),
    protein: round1(base.p * (1 + wiggle * 5)),
    fat: round1(base.f * (1 + wiggle * 5)),
    calories: Math.round(base.cal * (1 + wiggle * 5)),
  };
}

// 슬롯·결손 패턴 정의 — 키 문자열로 분기.
// "full"          모든 슬롯 채움
// "two"           아침·저녁 두 슬롯만
// "lunch-only"    점심 한 슬롯만
// "macros-null"   슬롯은 있지만 매크로/칼로리 일부 null
// "no-image"      슬롯 있고 매크로 있는데 사진만 null
// "empty-slot"    슬롯 자체가 한 칸 비어 있음 (모든 표시 필드 null인 슬롯 placeholder 검증)
// "no-meals"      4슬롯 모두 placeholder
type Pattern =
  | "full"
  | "two"
  | "lunch-only"
  | "macros-null"
  | "no-image"
  | "empty-slot"
  | "no-meals";

function buildMeal(
  slot: MealSlot,
  seed: number,
  variant: "full" | "macros-null" | "no-image" | "empty",
): Meal {
  if (variant === "empty") {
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
  const photo = pickFoodPhoto(seed + slot.length);
  const name = pickFoodName(slot, seed);
  const macros = buildMacros(slot, seed);
  if (variant === "macros-null") {
    // 매크로 일부만 null — "임의 필드 null이면 그 행만 — 표시" 검증
    return {
      slot,
      imagePath: photo,
      foodName: name,
      carbs: macros.carbs,
      protein: null,
      fat: macros.fat,
      calories: null,
    };
  }
  if (variant === "no-image") {
    return {
      slot,
      imagePath: null,
      foodName: name,
      ...macros,
    };
  }
  return { slot, imagePath: photo, foodName: name, ...macros };
}

function buildMeals(seed: number, pattern: Pattern): Meal[] {
  // 슬롯 순서는 항상 4개 — 채움/빈칸 변형
  const slots: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
  switch (pattern) {
    case "full":
      return slots.map((s) => buildMeal(s, seed, "full"));
    case "two":
      return slots.map((s) =>
        s === "breakfast" || s === "dinner"
          ? buildMeal(s, seed, "full")
          : buildMeal(s, seed, "empty"),
      );
    case "lunch-only":
      return slots.map((s) =>
        s === "lunch" ? buildMeal(s, seed, "full") : buildMeal(s, seed, "empty"),
      );
    case "macros-null":
      return slots.map((s) =>
        s === "snack"
          ? buildMeal(s, seed, "empty")
          : buildMeal(s, seed, "macros-null"),
      );
    case "no-image":
      return slots.map((s) =>
        s === "snack"
          ? buildMeal(s, seed, "empty")
          : buildMeal(s, seed, "no-image"),
      );
    case "empty-slot":
      // 한두 슬롯만 비어 있어 부분 결손 슬롯 placeholder 검증
      return slots.map((s) =>
        s === "lunch" || s === "dinner"
          ? buildMeal(s, seed, "full")
          : buildMeal(s, seed, "empty"),
      );
    case "no-meals":
      return slots.map((s) => buildMeal(s, seed, "empty"));
  }
}

// 회고 풀 — 길이·톤 다양화.
const REFLECTIONS: string[] = [
  "야식을 피했더니 아침이 가벼웠다.",
  "회식이 있었지만 한 잔만 마셨다. 작은 승리.",
  "비 오는 날의 따뜻한 죽 한 그릇이 좋았다.",
  "산책 30분, 마음이 조금 풀렸다.",
  "오늘은 사진을 못 찍었지만 기록은 남기고 싶어서.",
  "업무가 바빠서 점심을 거의 못 챙겼다. 내일은 미리 도시락을.",
  "주말이라 그런지 마음이 한결 여유로웠다. 오랜만에 직접 요리.",
  "체중계가 살짝 올라가서 속상했지만, 그래도 기록은 남긴다.",
  "오늘은 단백질을 의식적으로 챙겨봤다.",
  "친구와 만나서 외식. 메뉴 선택이 아쉬움.",
  "가벼운 운동 후 먹은 한 끼가 가장 맛있었다.",
  "물을 2L 가까이 마신 하루.",
  "달콤한 게 너무 당겼지만 과일로 바꿔봤다.",
  "출근 전 아침을 빼먹었다. 점심이 폭주.",
  "조용한 저녁. 책 한 권과 함께.",
  "오늘은 그냥 그런 하루였다. 기록만이라도.",
  "운동 후 단백질 섭취 — 닭가슴살이 든든했다.",
  "회사 동료들과 점심. 메뉴는 평범했다.",
  "오늘 컨디션이 안 좋아서 가볍게.",
  "어젯밤 야식의 후폭풍이 컸다. 아침을 거의 못 먹음.",
];

function pickReflection(seed: number): string | null {
  // 일부 날짜는 회고 없음 (사진만 남기는 날)
  if (seed % 7 === 0) return null;
  const idx = ((seed % REFLECTIONS.length) + REFLECTIONS.length) %
    REFLECTIONS.length;
  return REFLECTIONS[idx];
}

function pickWeight(seed: number, dayIndex: number): number | null {
  // 70.0 → 65.2 사이로 점진 감소 (홈 mock 차트와 톤 일치)
  // 일부 날짜는 체중 미기록
  if (seed % 5 === 1) return null;
  const days = 89; // 02-01 ~ 04-30
  const start = 70.0;
  const end = 65.0;
  // 약간의 노이즈 + 단조 감소
  const progress = Math.min(dayIndex / days, 1);
  const noise = ((seed % 9) - 4) * 0.08;
  const w = start + (end - start) * progress + noise;
  return Math.round(w * 10) / 10;
}

// 결정 가능한 패턴 분배 — 시드 기반 라운드로빈
function pickPattern(seed: number): Pattern {
  const k = seed % 11;
  if (k < 4) return "full"; // 4/11
  if (k < 6) return "two"; // 2/11
  if (k === 6) return "lunch-only";
  if (k === 7) return "macros-null";
  if (k === 8) return "no-image";
  if (k === 9) return "empty-slot";
  return "no-meals"; // k === 10 (= 1/11) — 빈 4슬롯 검증
}

// 기록 보유 날짜 풀 — 02-01 ~ 04-26 사이에서 약 35건.
// 의도적으로 빈 날 多 (캘린더 일부 셀만 마커가 있어야 시각적으로 의미 있음).
const RECORD_DATES: string[] = [
  "2026-02-01", "2026-02-03", "2026-02-05", "2026-02-08", "2026-02-10",
  "2026-02-13", "2026-02-15", "2026-02-18", "2026-02-22", "2026-02-25",
  "2026-02-28",
  "2026-03-02", "2026-03-05", "2026-03-08", "2026-03-11", "2026-03-14",
  "2026-03-17", "2026-03-20", "2026-03-23", "2026-03-26", "2026-03-29",
  "2026-04-01", "2026-04-04", "2026-04-06", "2026-04-08", "2026-04-10",
  "2026-04-12", "2026-04-15", "2026-04-17", "2026-04-19", "2026-04-21",
  "2026-04-23", "2026-04-25", "2026-04-26",
];

// project.startDate 기준 dayIndex 계산
function dayIndexFromStart(iso: string): number {
  const start = new Date("2026-02-01T00:00:00");
  const cur = new Date(`${iso}T00:00:00`);
  return Math.round((cur.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

// 모든 엔트리 — 진입 시점에 1회 빌드 (모듈 로드 시 결정).
export const MOCK_ENTRIES: DailyEntry[] = RECORD_DATES.map((date, i) => {
  const seed = seedFromDate(date);
  const pattern = pickPattern(seed);
  return {
    id: `entry-${date}`,
    projectId: PROJECT_ID,
    date,
    weight: pickWeight(seed, dayIndexFromStart(date)),
    reflection: pickReflection(seed),
    meals: buildMeals(seed + i, pattern),
  };
});

// 02-project — entry 존재 정의의 단일 진실.
// "weight·reflection·meals 중 하나라도 의미있으면 entry 있음."
// MOCK_ENTRIES 빌드 결과가 모두 비어 있을 수도 있으므로 (패턴 no-meals + weight null + reflection null)
// 여기서 한 번 더 필터해 진짜 유효 엔트리만 노출. 달력 마커·리스트·단건 조회 모두 이 함수를 통과한다.
const VALID_ENTRIES: DailyEntry[] = MOCK_ENTRIES.filter(hasAnyEntryContent);

// 날짜로 단건 조회. 없거나 콘텐츠가 비어 있으면 null (= EmptyDate 분기).
export function findEntryByDate(date: string): DailyEntry | null {
  return VALID_ENTRIES.find((e) => e.date === date) ?? null;
}

// 모든 유효 엔트리 — calendar mock이 월별 필터에 사용.
export function getValidEntries(): DailyEntry[] {
  return VALID_ENTRIES;
}

// BE-P1/BE-H3 — slot 우선순위(아침→점심→저녁→간식)로 가장 빠른 활성 끼니 한 건.
// 모든 슬롯이 빈 placeholder면 null. 사진이 없는 카드도 음식명으로 의미 단서가 남는다.
function pickFirstMeal(meals: Meal[]) {
  for (const slot of MEAL_SLOT_ORDER) {
    const m = meals.find((x) => x.slot === slot && !isMealEmpty(x));
    if (m) {
      return { slot: m.slot, imagePath: m.imagePath, foodName: m.foodName };
    }
  }
  return null;
}

// 카드 리스트 — Date 내림차순 + 최대 limit개 슬라이스.
// 02-project §5.4: 한 달 ≤ 31개라 limit=31로 충분 (D6 후보 — month 쿼리는 후속 라운드).
export function listMockEntries(limit: number, offset: number = 0) {
  const sorted = [...VALID_ENTRIES].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );
  const items = sorted.slice(offset, offset + limit).map((e) => {
    const firstMeal = pickFirstMeal(e.meals);
    return {
      id: e.id,
      date: e.date,
      weight: e.weight,
      reflection: e.reflection,
      mealCount: e.meals.filter((m) => !isMealEmpty(m)).length,
      // legacy — 첫 imagePath 가 있는 끼니의 사진(슬롯 무관)
      firstMealImagePath:
        e.meals.find((m) => m.imagePath !== null)?.imagePath ?? null,
      // 신규 — slot 우선순위로 1건 (사진/음식명 모두 노출)
      firstMeal,
    };
  });
  return { total: sorted.length, items };
}
