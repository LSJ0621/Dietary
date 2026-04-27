// 04-book-preview — `GET /orders/preview` mock 응답 빌더.
// 데이터 출처는 02-project의 entries.ts(VALID_ENTRIES) — 두 화면이 동일 데이터를 보도록 단일 진실.
// dailyPages는 구간(rangeStart~rangeEnd) 안의 유효 entry만 필터.

import type {
  OrderPreview,
  PreviewResult,
  SnapshotCover,
  SnapshotDailyPage,
  SnapshotSummary,
} from "@/lib/types/book-preview";
import type { Project, Meal, MealSlot, DailyEntry } from "@/lib/types/project";
import { isMealEmpty } from "@/lib/types/project";
import { getValidEntries } from "./entries";
import { findCompletedBook } from "./completed-projects";
import { MOCK_ACTIVE_PROJECT, getActiveProjectMock } from "./project";

// 02-project Meal[] → snapshot meals 객체형 변환.
// "빈 슬롯" 정의(§5.3.3 — isMealEmpty)는 02-project와 통일 — 빈 슬롯은 null로 표현.
function mealsToSnapshot(
  meals: Meal[],
): SnapshotDailyPage["meals"] {
  const bySlot: Record<MealSlot, Meal | null> = {
    breakfast: null,
    lunch: null,
    dinner: null,
    snack: null,
  };
  for (const m of meals) {
    bySlot[m.slot] = isMealEmpty(m) ? null : m;
  }
  return {
    breakfast: bySlot.breakfast,
    lunch: bySlot.lunch,
    dinner: bySlot.dinner,
    snack: bySlot.snack,
  };
}

// 단일 entry → 일일 페이지 변환.
function entryToDailyPage(entry: DailyEntry): SnapshotDailyPage {
  return {
    date: entry.date,
    weight: entry.weight,
    reflection: entry.reflection,
    meals: mealsToSnapshot(entry.meals),
  };
}

// "2026.02.01 ~ 2026.04.30 · 89일"
function formatPeriodLabel(start: string, end: string): string {
  const dot = (iso: string) => iso.replace(/-/g, ".");
  const days = daysBetween(start, end) + 1;
  return `${dot(start)} ~ ${dot(end)} · ${days}일`;
}

function daysBetween(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

// 평균 칼로리·매크로 계산 — 채워진 끼니만 대상.
function buildAverages(pages: SnapshotDailyPage[]) {
  let calSum = 0;
  let calN = 0;
  let cSum = 0,
    cN = 0;
  let pSum = 0,
    pN = 0;
  let fSum = 0,
    fN = 0;
  for (const page of pages) {
    for (const slot of ["breakfast", "lunch", "dinner", "snack"] as const) {
      const meal = page.meals[slot];
      if (!meal) continue;
      if (meal.calories !== null) {
        calSum += meal.calories;
        calN++;
      }
      if (meal.carbs !== null) {
        cSum += meal.carbs;
        cN++;
      }
      if (meal.protein !== null) {
        pSum += meal.protein;
        pN++;
      }
      if (meal.fat !== null) {
        fSum += meal.fat;
        fN++;
      }
    }
  }
  // 슬롯 평균이 아니라 "하루 평균"이 자연스러우므로 슬롯 합/날짜 N으로 환산.
  // — 단, 비어 있는 슬롯이 많을 때 분모를 잘못 잡으면 부풀림.
  // 본 미리보기 카피("평균")는 1일 평균 칼로리를 의미. 슬롯합 / 일수.
  const dayN = pages.length;
  return {
    averageCalories: dayN > 0 && calN > 0 ? Math.round(calSum / dayN) : null,
    averageMacros: {
      carbs: dayN > 0 && cN > 0 ? round1(cSum / dayN) : null,
      protein: dayN > 0 && pN > 0 ? round1(pSum / dayN) : null,
      fat: dayN > 0 && fN > 0 ? round1(fSum / dayN) : null,
    },
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildSummary(pages: SnapshotDailyPage[]): SnapshotSummary {
  const weightSeries = pages
    .filter((p) => p.weight !== null)
    .map((p) => ({ date: p.date, weight: p.weight as number }));
  const start = weightSeries[0]?.weight ?? null;
  const end = weightSeries[weightSeries.length - 1]?.weight ?? null;
  const weightChange = start !== null && end !== null ? round1(end - start) : null;
  const { averageCalories, averageMacros } = buildAverages(pages);
  return {
    totalRecordedDays: pages.length,
    averageCalories,
    averageMacros,
    weightChange,
    weightSeries,
  };
}

function buildCover(
  project: Project,
  rangeStart: string,
  rangeEnd: string,
  weightSeries: SnapshotSummary["weightSeries"],
): SnapshotCover {
  return {
    title: project.name,
    period: formatPeriodLabel(rangeStart, rangeEnd),
    coverSourcePath: project.coverImagePath,
    startWeight: weightSeries[0]?.weight ?? null,
    endWeight: weightSeries[weightSeries.length - 1]?.weight ?? null,
  };
}

// 단일 진실 — 활성/종료 프로젝트 모두 같은 entries.ts 풀을 본다.
// (활성·종료가 다른 데이터 소스를 가지면 시각 검증 시 어느 쪽이 실제인지 알 수 없어
//  미리보기 신뢰가 떨어짐. mock 단계에선 같은 풀을 보는 게 단순함을 산다.)
//
// 1라운드 회귀: 활성 항목을 시드 const 직접 참조하면 06-projects-form 편집 후
// 04 미리보기/표지/이름이 옛 값으로 보임. 활성 슬롯은 항상 getter로 최신화.
function findProjectInMock(projectId: string): Project | null {
  if (projectId === MOCK_ACTIVE_PROJECT.id) {
    return getActiveProjectMock() ?? MOCK_ACTIVE_PROJECT;
  }
  return findCompletedBook(projectId);
}

// `GET /orders/preview` mock 본체.
// EmptyRange = 구간 안 dailyPages 0건 → ok:false + EMPTY_ORDER_RANGE 반환 (§3 EmptyRange 분기).
// INVALID_RANGE = end < start.
// PROJECT_NOT_FOUND = id 매치 X.
export function getMockPreview(
  projectId: string,
  rangeStart: string,
  rangeEnd: string,
  caseId?: string,
): PreviewResult {
  // 케이스 토글 — 강제 EmptyRange (?case=empty-range)
  if (caseId === "empty-range") {
    return { ok: false, error: "EMPTY_ORDER_RANGE" };
  }
  const project = findProjectInMock(projectId);
  if (!project) return { ok: false, error: "PROJECT_NOT_FOUND" };

  if (rangeEnd < rangeStart) return { ok: false, error: "INVALID_RANGE" };
  if (rangeStart < project.startDate || rangeEnd > project.endDate) {
    return { ok: false, error: "RANGE_OUT_OF_PROJECT" };
  }

  // 구간 안 유효 entry만 필터 → 일일 페이지로 변환.
  // 활성 프로젝트는 entries.ts의 풀을, 종료 프로젝트는 그 풀을 "이 프로젝트 기간으로 시프트"해 재사용.
  const entries =
    project.id === MOCK_ACTIVE_PROJECT.id
      ? getValidEntries()
      : shiftEntriesToProject(getValidEntries(), project);

  const dailyPages = entries
    .filter((e) => e.date >= rangeStart && e.date <= rangeEnd)
    .map(entryToDailyPage)
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  if (dailyPages.length === 0) {
    return { ok: false, error: "EMPTY_ORDER_RANGE" };
  }

  const summary = buildSummary(dailyPages);
  const cover = buildCover(project, rangeStart, rangeEnd, summary.weightSeries);

  const preview: OrderPreview = {
    projectId: project.id,
    projectName: project.name,
    rangeStart,
    rangeEnd,
    cover,
    dailyPages,
    summary,
  };
  return { ok: true, data: preview };
}

// 종료 프로젝트용 — 기존 entries.ts 풀(2026-02 ~ 2026-04)을 해당 프로젝트의 startDate부터 시프트해 재사용.
// (mock 단계 단순화 — 종료 프로젝트마다 별도 풀을 만들면 데이터 작성·동기화 비용이 큼.
//  실제 백엔드에서는 프로젝트별 entries가 자연히 다른 날짜를 갖게 됨.)
function shiftEntriesToProject(
  source: DailyEntry[],
  project: Project,
): DailyEntry[] {
  const sourceStart = new Date("2026-02-01T00:00:00");
  const projectStart = new Date(`${project.startDate}T00:00:00`);
  const projectEnd = new Date(`${project.endDate}T00:00:00`);
  const offsetDays = Math.round(
    (projectStart.getTime() - sourceStart.getTime()) / (1000 * 60 * 60 * 24),
  );
  return source
    .map((e) => {
      const orig = new Date(`${e.date}T00:00:00`);
      const shifted = new Date(orig);
      shifted.setDate(shifted.getDate() + offsetDays);
      const iso = shifted.toISOString().slice(0, 10);
      return { ...e, date: iso, projectId: project.id };
    })
    .filter((e) => {
      const d = new Date(`${e.date}T00:00:00`);
      return d >= projectStart && d <= projectEnd;
    });
}
