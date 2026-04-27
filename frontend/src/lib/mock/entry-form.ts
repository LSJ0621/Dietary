// 05-entry — 폼 저장/삭제 mock.
// 실제 mock entries 풀(lib/mock/entries.ts)은 진입 시 1회 빌드되어 변경 X.
// 본 mock은 PUT/DELETE의 "응답 시뮬레이션"만 책임 — 실제 데이터 변경은 백엔드 붙은 뒤 자동 반영.

import type { DailyEntry } from "@/lib/types/project";
import { MEAL_SLOT_ORDER } from "@/lib/types/project";
import type { EntryFormBody } from "@/lib/types/entry-form";

// 클라이언트가 바로 구분할 수 있다록 코드+상태를 명시.
// filter 단일 매핑(backend/common/filters/all-exceptions.filter)과 같은 정신.
//
// detail은 06-projects-form §5.4 기간 축소 안전망(`{minimumRange}`)처럼
// 에러 코드별 부가 페이로드를 운반한다. 호출자가 `err.detail`을 필요한 모양으로 좁혀서 사용.
export class MockBusinessError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: unknown;
  constructor(
    code: string,
    status: number,
    message?: string,
    detail?: unknown,
  ) {
    super(message ?? code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

// 빈 본문 검증 — 모든 필드(weight·reflection·meals 6필드*4)가 null이면 EMPTY_ENTRY.
function isBodyEmpty(body: EntryFormBody): boolean {
  if (body.weight !== null) return false;
  if (body.reflection !== null && body.reflection.trim().length > 0) {
    return false;
  }
  for (const m of body.meals) {
    if (
      m.imagePath !== null ||
      m.foodName !== null ||
      m.carbs !== null ||
      m.protein !== null ||
      m.fat !== null ||
      m.calories !== null
    ) {
      return false;
    }
  }
  return true;
}

// PUT mock — 빈 본문이면 422 시뮬, 아니면 저장된 형태로 echo.
export async function putMockEntry(
  projectId: string,
  date: string,
  body: EntryFormBody,
): Promise<DailyEntry> {
  // 약간의 딜레이로 saving 상태 시각 검증
  await new Promise((resolve) => setTimeout(resolve, 250));

  if (isBodyEmpty(body)) {
    throw new MockBusinessError(
      "EMPTY_ENTRY",
      422,
      "한 줄이라도 채워보세요. 모두 비워둔 채로는 남길 수 없어요.",
    );
  }

  // 4슬롯 강제 — 본문에 누락된 슬롯은 placeholder로 보충 (응답 모양 일치).
  const slotMap = new Map(body.meals.map((m) => [m.slot, m]));
  return {
    id: `entry-${date}`,
    projectId,
    date,
    weight: body.weight,
    reflection: body.reflection,
    meals: MEAL_SLOT_ORDER.map((slot) => {
      const m = slotMap.get(slot);
      if (!m) {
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
      return { ...m };
    }),
  };
}

export async function deleteMockEntry(
  projectId: string,
  date: string,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  console.warn(`[mock] DELETE /projects/${projectId}/entries/${date}`);
}
