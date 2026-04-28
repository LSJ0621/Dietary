import { DailyEntry, Meal, MealSlot, Project } from '@prisma/client';
import {
  OrderSnapshot,
  SnapshotDailyPage,
  SnapshotMeal,
  SnapshotMealsBySlot,
} from './order-snapshot.types';

/**
 * 주문 생성 시점에 Project · DailyEntry · Meal 원본을 읽어
 * docs/erd/04-order.md §3 구조의 OrderSnapshot 으로 직렬화한다.
 *
 * 주의:
 *  - 이 함수는 "박제" 책임만 진다. DB 저장은 service 가 처리.
 *  - 입력은 이미 [rangeStart, rangeEnd] 구간 + 활성(deletedAt:null) 으로 필터링된 상태여야 한다.
 *  - 호출자가 entries 를 date asc 로 정렬해 넘긴다.
 */
export interface BuildSnapshotInput {
  project: Project;
  rangeStart: Date;
  rangeEnd: Date;
  /** [rangeStart, rangeEnd] 구간 내 활성 DailyEntry — date asc 정렬 + meals(활성) include */
  entries: Array<DailyEntry & { meals: Meal[] }>;
  /** 주문 생성 시각 — 호출 시점에 service 가 고정값을 넘김 */
  createdAt: Date;
}

export function buildSnapshot(input: BuildSnapshotInput): OrderSnapshot {
  const { project, rangeStart, rangeEnd, entries, createdAt } = input;

  // 구간 첫·마지막 weight — entries 가 date asc 라 가정
  const weighted = entries.filter(
    (e): e is DailyEntry & { meals: Meal[]; weight: number } => e.weight !== null,
  );
  const startWeight = weighted.length > 0 ? weighted[0].weight : null;
  const endWeight = weighted.length > 0 ? weighted[weighted.length - 1].weight : null;

  // 평균 매크로·칼로리 — 끼니 0건이면 산출 불가(null). 일부 영양소만 누락이면 average() 가 0 으로 수렴.
  // docs/screens/08-orders-user.md §5.7 — 거짓 0 fallback 차단(시연 시 "0kcal/일" 노출 방지).
  const allMeals = entries.flatMap((e) => e.meals);
  const hasMeal = allMeals.length > 0;
  const averageCalories = hasMeal ? average(allMeals.map((m) => m.calories)) : null;
  const averageMacros = hasMeal
    ? {
        carbs: average(allMeals.map((m) => m.carbs)),
        protein: average(allMeals.map((m) => m.protein)),
        fat: average(allMeals.map((m) => m.fat)),
      }
    : null;

  const weightSeries = weighted.map((e) => ({
    date: formatDateOnly(e.date),
    weight: e.weight,
  }));

  return {
    orderMetadata: {
      createdAt: createdAt.toISOString(),
      projectId: project.id,
      projectName: project.name,
      projectPeriod: {
        startDate: formatDateOnly(project.startDate),
        endDate: formatDateOnly(project.endDate),
      },
      orderRange: {
        startDate: formatDateOnly(rangeStart),
        endDate: formatDateOnly(rangeEnd),
      },
    },
    bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
    cover: {
      title: project.name,
      period: `${formatDotted(rangeStart)} ~ ${formatDotted(rangeEnd)}`,
      coverSourcePath: project.coverImagePath,
      startWeight,
      endWeight,
    },
    dailyPages: entries.map(toDailyPage),
    summary: {
      totalRecordedDays: entries.length,
      averageCalories,
      averageMacros,
      // 체중 기록 0건이면 null. 거짓 0 fallback 금지(시연 시 "0kg 변화" 노출 방지).
      weightChange:
        startWeight !== null && endWeight !== null
          ? round2(endWeight - startWeight)
          : null,
      weightSeries,
    },
  };
}

// ─────────────────────────── 내부 헬퍼 ───────────────────────────

function toDailyPage(entry: DailyEntry & { meals: Meal[] }): SnapshotDailyPage {
  return {
    date: formatDateOnly(entry.date),
    weight: entry.weight,
    reflection: entry.reflection,
    meals: groupMealsBySlot(entry.meals),
  };
}

/**
 * Meal 배열 → 4슬롯 고정 키 객체.
 * 같은 슬롯이 두 번 들어올 수 없다는 가정(부분 유니크 인덱스로 보장).
 */
function groupMealsBySlot(meals: Meal[]): SnapshotMealsBySlot {
  const result: SnapshotMealsBySlot = {
    breakfast: null,
    lunch: null,
    dinner: null,
    snack: null,
  };
  for (const m of meals) {
    result[m.slot as MealSlot] = toSnapshotMeal(m);
  }
  return result;
}

function toSnapshotMeal(m: Meal): SnapshotMeal {
  return {
    photoSourcePath: m.imagePath,
    description: m.foodName,
    carbs: m.carbs,
    protein: m.protein,
    fat: m.fat,
    calories: m.calories,
  };
}

/** 'YYYY-MM-DD' (UTC 자정 Date 가정) */
function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 'YYYY.MM.DD' — cover.period 표기 */
function formatDotted(d: Date): string {
  return formatDateOnly(d).replaceAll('-', '.');
}

/** 평균 — null 제외, 분모 0 이면 0 */
function average(values: Array<number | null>): number {
  const real = values.filter((v): v is number => v !== null);
  if (real.length === 0) return 0;
  const sum = real.reduce((a, b) => a + b, 0);
  return round2(sum / real.length);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
