// 04-book-preview 화면이 호출하는 API 래퍼.

import type { Order, OrderListResponse, OrderStatus } from "@/lib/types/order";
import type { Meal, MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_ORDER } from "@/lib/types/project";
import type {
  OrderPreview,
  PreviewResult,
  ProjectOptions,
  SnapshotDailyPage,
} from "@/lib/types/book-preview";
import { apiFetch } from "./client";

// 백엔드 snapshot meal 모양(BE-B2). 키명 정합 단일 진실은
// `backend/src/order/snapshot/order-snapshot.types.ts:SnapshotMeal`.
// FE 내부 모양(Meal)과 키 이름이 다르므로(이미지/음식명) 적응이 필요하다.
interface BackendSnapshotMeal {
  photoSourcePath: string | null;
  description: string | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
}

// 백엔드 snapshot 일일 페이지(meals만 BE 키 모양). 나머지 필드는 FE와 동일.
interface BackendSnapshotDailyPage {
  date: string;
  weight: number | null;
  reflection: string | null;
  meals: {
    breakfast: BackendSnapshotMeal | null;
    lunch: BackendSnapshotMeal | null;
    dinner: BackendSnapshotMeal | null;
    snack: BackendSnapshotMeal | null;
  };
}

// BE-B2 적응 — 백엔드 snapshot meal → FE 내부 Meal.
// 키 매핑:
//   photoSourcePath → imagePath  (manifest의 photoPath와 구별. ZIP 변환은 export 단계에서만)
//   description     → foodName
// slot 키는 부모 객체의 키에서 받아 채운다.
function snapshotMealToMeal(
  slot: MealSlot,
  m: BackendSnapshotMeal | null,
): Meal | null {
  if (!m) return null;
  return {
    slot,
    imagePath: m.photoSourcePath,
    foodName: m.description,
    carbs: m.carbs,
    protein: m.protein,
    fat: m.fat,
    calories: m.calories,
  };
}

// 백엔드 dailyPage[] → FE SnapshotDailyPage[] 적응.
// 다른 필드(date·weight·reflection)는 동일하므로 meals 객체만 정규화.
export function adaptDailyPagesFromBackend(
  pages: BackendSnapshotDailyPage[],
): SnapshotDailyPage[] {
  return pages.map((p) => ({
    date: p.date,
    weight: p.weight,
    reflection: p.reflection,
    meals: {
      breakfast: snapshotMealToMeal("breakfast", p.meals.breakfast),
      lunch: snapshotMealToMeal("lunch", p.meals.lunch),
      dinner: snapshotMealToMeal("dinner", p.meals.dinner),
      snack: snapshotMealToMeal("snack", p.meals.snack),
    },
  }));
}

// 사용처 외부 import 가능하도록 type만 노출.
export type { BackendSnapshotDailyPage, BackendSnapshotMeal };

// MEAL_SLOT_ORDER는 04-book-preview consumer 코드 일관성을 위해 재export하지 않는다 —
// 본 파일은 어댑터 책임만 담당. consumer는 기존대로 `@/lib/types/project`에서 import.
void MEAL_SLOT_ORDER;

// 컨트롤 바 Select용 — 활성 1개 + 종료 N개를 한 번에.
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function getProjectOptions(
  _caseId?: string,
): Promise<ProjectOptions> {
  void _caseId;
  // 백엔드: 두 호출을 병렬로
  const [activeRes, completedRes] = await Promise.all([
    apiFetch("/projects/active").catch(() => null),
    apiFetch("/projects?status=completed&limit=100"),
  ]);
  const active =
    activeRes && activeRes.status !== 404
      ? await activeRes.json()
      : null;
  const completed = await completedRes.json();
  return { active, completed: completed.items ?? completed };
}

// `GET /orders/preview?projectId&rangeStart&rangeEnd`
// 422 EMPTY_ORDER_RANGE / 422 INVALID_RANGE / 422 RANGE_OUT_OF_PROJECT / 404 PROJECT_NOT_FOUND을
// PreviewResult.ok=false로 정규화 (페이지에서 try/catch 한 번만 잡으면 됨).
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function getPreview(
  projectId: string,
  rangeStart: string,
  rangeEnd: string,
  _caseId?: string,
): Promise<PreviewResult> {
  void _caseId;
  const url = `/orders/preview?projectId=${encodeURIComponent(projectId)}&rangeStart=${rangeStart}&rangeEnd=${rangeEnd}`;
  try {
    const res = await apiFetch(url);
    // 백엔드 응답은 dailyPages[].meals.{slot}이 BE-B2 키(photoSourcePath/description).
    // FE 내부 Meal 모양으로 적응 후 반환 — consumer는 imagePath/foodName 그대로 사용.
    const raw = (await res.json()) as Omit<OrderPreview, "dailyPages"> & {
      dailyPages: BackendSnapshotDailyPage[];
    };
    const data: OrderPreview = {
      ...raw,
      dailyPages: adaptDailyPagesFromBackend(raw.dailyPages),
    };
    return { ok: true, data };
  } catch {
    // apiFetch는 비-2xx에서 throw — 본격 백엔드 붙으면 status별 분기 추가.
    return { ok: false, error: "UNKNOWN" };
  }
}

// `POST /orders` — 주문 확정. 다이얼로그 "주문하기" 클릭 시 호출.
export async function createOrder(input: {
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
}): Promise<Order> {
  const res = await apiFetch("/orders", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return (await res.json()) as Order;
}

// 미처리 주문 여부 — pending + processing 두 번 호출 후 OR.
// (§5.5 비활성 자리 유지 안내용. status enum 단일이라 두 번 호출 부담 작음.)
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function checkUnprocessedOrders(
  projectId: string,
  _caseId?: string,
): Promise<boolean> {
  void _caseId;
  const [p, q] = await Promise.all([
    listOrders({ projectId, status: "pending", limit: 1 }),
    listOrders({ projectId, status: "processing", limit: 1 }),
  ]);
  return p.total > 0 || q.total > 0;
}

// `GET /orders` — 일반 리스트 (현재는 미처리 체크에서만 사용. 05 화면에서 본격 활용)
export async function listOrders(opts?: {
  projectId?: string;
  status?: OrderStatus;
  limit?: number;
  offset?: number;
}): Promise<OrderListResponse> {
  const params = new URLSearchParams();
  if (opts?.projectId) params.set("projectId", opts.projectId);
  if (opts?.status) params.set("status", opts.status);
  if (opts?.limit !== undefined) params.set("limit", String(opts.limit));
  if (opts?.offset !== undefined) params.set("offset", String(opts.offset));
  const res = await apiFetch(`/orders?${params.toString()}`);
  return (await res.json()) as OrderListResponse;
}
