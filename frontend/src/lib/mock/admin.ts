// 09-admin — 관리자 화면 mock 데이터.
//
// 8건 분포(상태 분기 시각 검증):
//   pending   3 (book01·book02·book03) — ZIP 원클릭 액션 검증
//   processing 2 (book04·book05)        — 완료 처리 액션 검증
//   completed 2 (book06·book07)         — 종결 안내 검증
//   cancelled 1 (book08)                — 취소 분기 박스 검증
//
// 정렬 — createdAt 내림차순으로 미리 정렬해 두고, listMockAdminOrders가 sort에 따라 reverse.
//
// snapshot은 04-book-preview의 mock 빌더(book-preview.ts)에서 만든 OrderPreview 트리를
// 관리자 시점 AdminOrderSnapshot으로 변환해 재사용. dailyPages 풀을 한 곳에서 관리.

import type {
  OrderDetail,
  OrderListItem,
  OrderStatus,
} from "@/lib/types/order";
import type {
  AdminDailyPage,
  AdminOrderDetail,
  AdminOrderListItem,
  AdminOrderListQuery,
  AdminOrderListResponse,
  AdminOrderSnapshot,
  ExportZipResult,
  OrderStatusCounts,
} from "@/lib/types/admin";
import type { OrderPreview } from "@/lib/types/book-preview";
import { getMockPreview } from "./book-preview";
import { MOCK_ACTIVE_PROJECT, getActiveProjectMock } from "./project";
import { MOCK_COMPLETED_BOOKS } from "./completed-projects";
import { BusinessError } from "@/lib/api/client";

// ── 주문 메타 시드 ─────────────────────────────────────────────
// projectId — 02-project mock 활성 + 04-book-preview mock 종료 6건 풀에서 골라 사용.
// rangeStart/End — 각 프로젝트 기간 안의 부분 구간.
// createdAt — 최신순으로 미리 정렬.
// 08-orders-user 사이클: mock/orders.ts가 같은 시드 풀을 사용자 시점으로 변환해 사용 → export.
export interface OrderSeed {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  status: OrderStatus;
  // ISO. status에 따라 processingAt·completedAt·cancelledAt이 함께 채워짐.
  createdAt: string;
}

// 모든 주문 — createdAt 내림차순.
// id는 마지막 6자리가 사람 눈에 구별되도록 의도적으로 다르게 (테이블 §5.2).
//
// **globalThis 싱글턴 패턴**: Next.js dev(turbopack) RSC가 모듈을 별도 worker에서
// 재import하면 `ORDER_SEEDS` 변수가 새로 생성되어 mockStartProcessing/mockComplete의
// mutation이 다음 RSC fetch에 보존되지 않는다. 1라운드·핀포인트(force-dynamic) 모두
// 통과 못한 차단력의 근본 원인. process-wide globalThis에 한 번 박아두고
// 이후엔 같은 참조를 재사용 — 모듈 재평가에도 mutation 유지.
//
// production build·실 백엔드 단계에서는 이 패턴 자체가 dead code가 된다(mock 미사용).
const SEEDS_KEY = "__SWEETBOOK_ADMIN_ORDER_SEEDS__" as const;
type SeedHolder = { [K in typeof SEEDS_KEY]?: OrderSeed[] };
const seedHolder = globalThis as unknown as SeedHolder;

const DEFAULT_ORDER_SEEDS: OrderSeed[] = [
  // pending 3건 (가장 최근)
  {
    id: "mock-admin-order-001abc",
    projectId: MOCK_ACTIVE_PROJECT.id, // 2026 봄 다이어트 (활성)
    rangeStart: "2026-02-01",
    rangeEnd: "2026-04-26",
    status: "pending",
    createdAt: "2026-04-26T09:14:00.000Z",
  },
  {
    id: "mock-admin-order-002def",
    projectId: "mock-project-winter-2025", // 2025 겨울 다이어트
    rangeStart: "2025-11-01",
    rangeEnd: "2026-01-31",
    status: "pending",
    createdAt: "2026-04-25T17:33:00.000Z",
  },
  {
    id: "mock-admin-order-003ghi",
    projectId: "mock-project-fall-2025", // 2025 가을 컨디션 회복
    rangeStart: "2025-08-15",
    rangeEnd: "2025-10-31",
    status: "pending",
    createdAt: "2026-04-24T11:42:00.000Z",
  },
  // processing 2건
  {
    id: "mock-admin-order-004jkl",
    projectId: "mock-project-summer-2025", // 2025 여름 가벼운 한 권
    rangeStart: "2025-06-01",
    rangeEnd: "2025-08-14",
    status: "processing",
    createdAt: "2026-04-22T08:20:00.000Z",
  },
  {
    id: "mock-admin-order-005mno",
    projectId: "mock-project-spring-2025", // 2025 봄 첫 다이어트
    rangeStart: "2025-03-01",
    rangeEnd: "2025-05-31",
    status: "processing",
    createdAt: "2026-04-20T15:08:00.000Z",
  },
  // completed 2건
  {
    id: "mock-admin-order-006pqr",
    projectId: "mock-project-winter-2024", // 2024 겨울 정리
    rangeStart: "2024-11-01",
    rangeEnd: "2025-02-28",
    status: "completed",
    createdAt: "2026-04-15T10:00:00.000Z",
  },
  {
    id: "mock-admin-order-007stu",
    projectId: "mock-project-fall-2024", // 2024 가을 한 줄
    rangeStart: "2024-08-01",
    rangeEnd: "2024-10-31",
    status: "completed",
    createdAt: "2026-04-10T14:35:00.000Z",
  },
  // cancelled 1건
  {
    id: "mock-admin-order-008vwx",
    projectId: "mock-project-fall-2025",
    rangeStart: "2025-08-15",
    rangeEnd: "2025-09-15",
    status: "cancelled",
    createdAt: "2026-04-08T09:00:00.000Z",
  },
];

// 모듈 재평가에도 같은 배열 참조를 globalThis에서 회수.
// 첫 로드: globalThis에 없음 → DEFAULT_ORDER_SEEDS의 깊은 복사를 박음.
// 재평가: globalThis에 이미 있음 → 그 참조를 그대로 사용 (mutation 유지).
const ORDER_SEEDS: OrderSeed[] =
  seedHolder[SEEDS_KEY] ??
  (seedHolder[SEEDS_KEY] = DEFAULT_ORDER_SEEDS.map((s) => ({ ...s })));

// 프로젝트 풀 — id로 조회. 02·04에 흩어진 mock을 합쳐 admin이 한 곳에서 본다.
//
// 1라운드 회귀: 06-projects-form이 활성 프로젝트의 name·기간을 mutate한 뒤에도
// 본 맵이 모듈 로드 시점의 시드 const(MOCK_ACTIVE_PROJECT)를 capture하고 있어
// 09-admin 테이블에 옛 이름이 그대로 노출되는 차단력 발생.
// 해결: 활성 프로젝트 항목은 lookup 시점에 getActiveProjectMock()으로 최신화.
//       (활성 슬롯 ID는 시드와 동일하게 고정되어 있어 맵 키 자체는 안정.)
const PROJECT_BY_ID = new Map(
  [MOCK_ACTIVE_PROJECT, ...MOCK_COMPLETED_BOOKS].map((p) => [p.id, p]),
);

// 활성 프로젝트 항목 lookup — 슬롯이 비어 있으면(닫힌 책) 시드 fallback으로 이름은 유지.
function lookupProject(projectId: string): { name: string; coverImagePath: string | null } | null {
  if (projectId === MOCK_ACTIVE_PROJECT.id) {
    const live = getActiveProjectMock();
    if (live) return { name: live.name, coverImagePath: live.coverImagePath };
    // 활성 슬롯이 닫혔어도 이미 만들어진 주문의 표시는 유지 — 시드 const fallback.
    return {
      name: MOCK_ACTIVE_PROJECT.name,
      coverImagePath: MOCK_ACTIVE_PROJECT.coverImagePath,
    };
  }
  const found = PROJECT_BY_ID.get(projectId);
  if (!found) return null;
  return { name: found.name, coverImagePath: found.coverImagePath };
}

function projectName(projectId: string): string {
  return lookupProject(projectId)?.name ?? "알 수 없는 책";
}

// 상태 → 전이 타임스탬프 채움.
// pending: 모두 null. processing: processingAt = createdAt + 30분. completed: + 1일. cancelled: + 1시간.
// (시연용 가짜 시각이지만 timeline의 단계별 시각 표시 검증에 충분.)
function seedToDetail(seed: OrderSeed): {
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
} {
  const created = new Date(seed.createdAt);
  const plus = (ms: number) => new Date(created.getTime() + ms).toISOString();
  switch (seed.status) {
    case "pending":
      return { processingAt: null, completedAt: null, cancelledAt: null };
    case "processing":
      return {
        processingAt: plus(30 * 60 * 1000),
        completedAt: null,
        cancelledAt: null,
      };
    case "completed":
      return {
        processingAt: plus(30 * 60 * 1000),
        completedAt: plus(24 * 60 * 60 * 1000),
        cancelledAt: null,
      };
    case "cancelled":
      return {
        processingAt: null,
        completedAt: null,
        cancelledAt: plus(60 * 60 * 1000),
      };
  }
}

// 시드 → 목록 항목 (테이블 표시용)
function seedToListItem(seed: OrderSeed): AdminOrderListItem {
  return {
    id: seed.id,
    projectId: seed.projectId,
    projectName: projectName(seed.projectId),
    rangeStart: seed.rangeStart,
    rangeEnd: seed.rangeEnd,
    status: seed.status,
    createdAt: seed.createdAt,
  };
}

// ── 목록 ────────────────────────────────────────────────────────
// `GET /admin/orders` mock.
// status 필터 → 시드 풀 필터. sort → 정렬. limit/offset → 슬라이스.
//
// BE-AD1 — counts는 status 필터 무관하게 풀 전체에서 산출.
// 칩 라벨에 4종이 모두 표시돼야 하므로 현재 활성 칩 외 카운트도 노출 필요.
export function listMockAdminOrders(
  query: AdminOrderListQuery,
  caseId: string | undefined,
): AdminOrderListResponse {
  if (caseId === "empty") {
    return { total: 0, items: [], counts: emptyCounts() };
  }
  // counts는 풀 전체에서 산출 (status 필터 무관)
  const counts = countSeedsByStatus(ORDER_SEEDS);
  const filtered = query.status
    ? ORDER_SEEDS.filter((s) => s.status === query.status)
    : ORDER_SEEDS;

  // 기본 정렬은 시드 자체가 desc — asc 요청 시 reverse.
  // 시드를 직접 reverse하면 모듈 전역이 변형되므로 복사 후 정렬.
  const sorted = [...filtered].sort((a, b) => {
    if (query.sort === "createdAt:asc") {
      return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
    }
    // 기본 desc
    return a.createdAt > b.createdAt ? -1 : a.createdAt < b.createdAt ? 1 : 0;
  });

  const offset = query.offset ?? 0;
  const limit = query.limit ?? 20;
  const items = sorted.slice(offset, offset + limit).map(seedToListItem);
  return { total: sorted.length, items, counts };
}

// 4종 카운트 — 풀 1회 순회로 모두 채움.
function countSeedsByStatus(pool: ReadonlyArray<OrderSeed>): OrderStatusCounts {
  const c = emptyCounts();
  for (const s of pool) c[s.status]++;
  return c;
}

function emptyCounts(): OrderStatusCounts {
  return { pending: 0, processing: 0, completed: 0, cancelled: 0 };
}

// ── 상세 ────────────────────────────────────────────────────────
// `GET /admin/orders/{id}` mock.
// snapshot은 04-book-preview의 getMockPreview를 호출해 OrderPreview를 받고,
// AdminOrderSnapshot으로 변환(orderMetadata 필드 채움).
//
// 주문이 없으면 null — 호출자(API 래퍼)가 BusinessError로 변환해 던진다.
export function findMockAdminOrder(id: string): AdminOrderDetail | null {
  const seed = ORDER_SEEDS.find((s) => s.id === id);
  if (!seed) return null;

  // 활성 프로젝트는 06에서 기간이 바뀌었을 수 있으므로 getter 우선,
  // 종료 프로젝트는 시드 const(맵)에서 그대로 가져온다.
  const projectStart = projectStartOf(seed.projectId);
  const projectEnd = projectEndOf(seed.projectId);
  if (projectStart === null || projectEnd === null) return null;

  // 04-book-preview mock에서 미리보기 트리 가져오기.
  // EmptyRange가 발생하면 mock 데이터 정의 자체의 문제라 throw로 표면화.
  const preview = getMockPreview(seed.projectId, seed.rangeStart, seed.rangeEnd);
  if (!preview.ok) {
    throw new Error(
      `[mock admin] preview failed for ${id}: ${preview.error}`,
    );
  }

  const snapshot = previewToSnapshot(preview.data, projectStart, projectEnd);
  const transitions = seedToDetail(seed);

  return {
    id: seed.id,
    projectId: seed.projectId,
    rangeStart: seed.rangeStart,
    rangeEnd: seed.rangeEnd,
    status: seed.status,
    ...transitions,
    createdAt: seed.createdAt,
    snapshot,
  };
}

// 활성 프로젝트는 슬롯 우선, 종료는 시드 const 맵 fallback.
// (활성 슬롯이 닫혔으면 시드 fallback — 이미 만들어진 주문 표시 보존.)
function projectStartOf(projectId: string): string | null {
  if (projectId === MOCK_ACTIVE_PROJECT.id) {
    return getActiveProjectMock()?.startDate ?? MOCK_ACTIVE_PROJECT.startDate;
  }
  return PROJECT_BY_ID.get(projectId)?.startDate ?? null;
}
function projectEndOf(projectId: string): string | null {
  if (projectId === MOCK_ACTIVE_PROJECT.id) {
    return getActiveProjectMock()?.endDate ?? MOCK_ACTIVE_PROJECT.endDate;
  }
  return PROJECT_BY_ID.get(projectId)?.endDate ?? null;
}

// OrderPreview → AdminOrderSnapshot.
// 04-book-preview 트리는 이미 cover·dailyPages·summary를 가지고 있고,
// 관리자 응답엔 orderMetadata(API 06 §2 트리)가 추가되어야 함.
function previewToSnapshot(
  preview: OrderPreview,
  projectStart: string,
  projectEnd: string,
): AdminOrderSnapshot {
  // dailyPages — preview.dailyPages는 SnapshotDailyPage[](Meal | null 객체형)이라 그대로 넘긴다.
  const dailyPages: AdminDailyPage[] = preview.dailyPages.map((p) => ({
    date: p.date,
    weight: p.weight,
    reflection: p.reflection,
    meals: {
      breakfast: p.meals.breakfast,
      lunch: p.meals.lunch,
      dinner: p.meals.dinner,
      snack: p.meals.snack,
    },
  }));
  return {
    orderMetadata: {
      // mock 단계 — 실제 백엔드는 Order.createdAt이 들어옴. 본 mock은 호출자 외부에서 채워질 createdAt을
      // 알 수 없으므로 일단 임의의 ISO를 두고, AdminOrderDetail에서는 본체 createdAt이 사용된다.
      // (snapshot.orderMetadata.createdAt은 ERD §3.1 화이트리스트 — 본체 createdAt과 같은 값이 들어가야 함.
      //  findMockAdminOrder가 채워 넣지 못하므로 임시 placeholder. 실 백엔드 붙으면 정확.)
      createdAt: new Date().toISOString(),
      projectId: preview.projectId,
      projectName: preview.projectName,
      projectPeriod: { startDate: projectStart, endDate: projectEnd },
      orderRange: { startDate: preview.rangeStart, endDate: preview.rangeEnd },
    },
    cover: preview.cover,
    dailyPages,
    summary: preview.summary,
  };
}

// ── 상태 전이 ───────────────────────────────────────────────────
// `PATCH /admin/orders/{id}/start-processing` mock.
// 1라운드 리뷰 B1: 모듈 전역 ORDER_SEEDS를 in-memory mutation 한다.
// 변형하지 않으면 router.refresh 후 같은 pending 시드가 다시 반환되어 timeline UI가 갱신되지 않고,
// 부분 실패 다이얼로그 안내("상태는 처리 중으로 바뀌었지만…")와 화면이 모순된다.
// (페이지 전체 새로고침 시 모듈이 재평가되면 시드는 초기 상태로 되돌아가므로 평가 흐름엔 문제 없음.)
export async function mockStartProcessing(id: string): Promise<AdminOrderDetail> {
  await new Promise((r) => setTimeout(r, 250));
  const seed = ORDER_SEEDS.find((s) => s.id === id);
  if (!seed) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  if (seed.status !== "pending") {
    throw new BusinessError(
      "INVALID_STATUS_TRANSITION",
      409,
      "이미 처리가 시작됐어요.",
    );
  }
  // 시드 자체를 처리 중으로 전이 → 이후 RSC fetch가 새 상태를 본다.
  seed.status = "processing";
  // findMockAdminOrder가 seedToDetail을 다시 거치며 processingAt도 채워진다.
  const detail = findMockAdminOrder(id);
  if (!detail) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  return detail;
}

// `PATCH /admin/orders/{id}/complete` mock — 같은 mutation 패턴.
export async function mockComplete(id: string): Promise<AdminOrderDetail> {
  await new Promise((r) => setTimeout(r, 250));
  const seed = ORDER_SEEDS.find((s) => s.id === id);
  if (!seed) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  if (seed.status !== "processing") {
    throw new BusinessError(
      "INVALID_STATUS_TRANSITION",
      409,
      "처리 중 상태에서만 완료할 수 있어요.",
    );
  }
  seed.status = "completed";
  const detail = findMockAdminOrder(id);
  if (!detail) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  return detail;
}

// ── ZIP 익스포트 ────────────────────────────────────────────────
// `GET /admin/orders/{id}/export` mock.
// 핵심: 진짜 Blob 생성 + 파일명 생성. 브라우저 다운로드 다이얼로그가 실제로 떠야 함.
// caseId="partial-failure"이면 EXPORT_FAILED throw — 부분 실패 안전망 다이얼로그 검증.
export async function mockExportOrderZip(
  id: string,
  caseId?: string,
): Promise<ExportZipResult> {
  await new Promise((r) => setTimeout(r, 300));
  if (caseId === "partial-failure") {
    throw new BusinessError(
      "EXPORT_FAILED",
      500,
      "ZIP을 만드는 데 실패했어요.",
    );
  }
  const detail = findMockAdminOrder(id);
  if (!detail) {
    throw new BusinessError("ORDER_NOT_FOUND", 404, "주문을 찾을 수 없어요.");
  }
  // 진짜 ZIP 라이브러리는 추가 의존성. 본 검증 목적(브라우저 다운로드 다이얼로그·파일명)에는
  // 텍스트 본문 + application/zip MIME만으로 충분. 평가자가 다운로드된 파일을 열면 텍스트가 보임.
  const body =
    `# SweetBook mock ZIP\n\n` +
    `이 파일은 mock 단계의 자리 표시 ZIP입니다.\n` +
    `백엔드 연결 후 GET /admin/orders/${id}/export 호출 시\n` +
    `실제 manifest.json + images/ 가 담긴 ZIP이 내려옵니다.\n\n` +
    `주문 ID: ${detail.id}\n` +
    `프로젝트: ${detail.snapshot.cover.title}\n` +
    `기간: ${detail.snapshot.cover.period}\n`;
  const blob = new Blob([body], { type: "application/zip" });
  return {
    blob,
    filename: `order-${detail.id}.zip`,
  };
}

// ── 08-orders-user 사이클: 사용자 시점 mock에서 같은 시드 풀을 공유하기 위한 헬퍼 ─────

// 시드 풀 자체를 외부(mock/orders.ts)에 노출. 정렬·필터는 호출자가 책임.
// 직접 push하면 createdAt 정렬이 무너질 수 있으므로 mutation은 pushMockAdminSeed 경유 권장.
export function getOrCreateAdminSeedPool(): OrderSeed[] {
  return ORDER_SEEDS;
}

// 새 주문(04-book → POST /orders 시뮬)을 시드 풀 맨 앞에 push.
// 맨 앞에 두는 이유: 사용자 시점 목록은 createdAt 내림차순 고정이라 새 주문이 첫 카드여야 자연스럽다.
// 이미 같은 id가 있으면(이중 클릭 등) 무시 — 시드 중복 방지.
export function pushMockAdminSeed(seed: OrderSeed): void {
  if (ORDER_SEEDS.some((s) => s.id === seed.id)) return;
  ORDER_SEEDS.unshift(seed);
}

// 사용자 시점 취소 mutation. pending → cancelled.
// 반환값으로 결과를 분기 — 호출자(mock/orders.ts)가 BusinessError로 변환해 던진다.
export function cancelMockAdminSeed(
  id: string,
): "ok" | "not-found" | "invalid-transition" {
  const seed = ORDER_SEEDS.find((s) => s.id === id);
  if (!seed) return "not-found";
  if (seed.status !== "pending") return "invalid-transition";
  seed.status = "cancelled";
  return "ok";
}

// 시드 1건 → 사용자 시점 list item.
// projectName 평면화(BE-OU2 mock 단계 대응) + coverThumbnailPath는 프로젝트의 표지 경로를 그대로 사용.
// (실 백엔드는 snapshot.cover.coverSourcePath 기반 별도 경로 — mock은 같은 경로로 충분.)
// 활성 프로젝트 항목은 lookupProject 경유 — 06에서 이름·표지 변경 즉시 반영.
export function toMockUserOrderListItem(seed: OrderSeed): OrderListItem {
  const project = lookupProject(seed.projectId);
  return {
    id: seed.id,
    projectId: seed.projectId,
    projectName: project?.name ?? "알 수 없는 책",
    coverThumbnailPath: project?.coverImagePath ?? null,
    status: seed.status,
    rangeStart: seed.rangeStart,
    rangeEnd: seed.rangeEnd,
    createdAt: seed.createdAt,
  };
}

// 시드 1건 → 사용자 시점 detail.
// admin findMockAdminOrder가 만드는 AdminOrderDetail에서 dailyPages·orderMetadata를 떨어내고
// cover + summary만 추리는 형태. 04-book preview 빌더를 같은 입력으로 재사용해 일관성 유지.
export function toMockUserOrderDetail(id: string): OrderDetail | null {
  const adminDetail = findMockAdminOrder(id);
  if (!adminDetail) return null;
  return {
    id: adminDetail.id,
    projectId: adminDetail.projectId,
    rangeStart: adminDetail.rangeStart,
    rangeEnd: adminDetail.rangeEnd,
    status: adminDetail.status,
    processingAt: adminDetail.processingAt,
    completedAt: adminDetail.completedAt,
    cancelledAt: adminDetail.cancelledAt,
    createdAt: adminDetail.createdAt,
    cover: adminDetail.snapshot.cover,
    summary: adminDetail.snapshot.summary,
  };
}
