// 02-project / 03-history / 04-book-preview / 05-entry / 06-projects-form / 08-09 주문 화면이
// 의존하는 활성 프로젝트 mock + 06-projects-form의 create/update/close/cover-upload mutation.
//
// **globalThis 싱글턴 패턴** — 09-admin과 같은 정책.
// dev(turbopack)에서 RSC가 모듈을 다시 import해도 mutation이 보존되도록
// 활성 프로젝트 참조를 process-wide globalThis에 박아 둔다.
// production build·실 백엔드 단계에서는 dead code (mock 미사용).

import type { Project } from "@/lib/types/project";
import type {
  CreateProjectInput,
  MinimumRange,
  UpdateProjectInput,
} from "@/lib/types/project-form";
import { findHistoryBook, pushClosedToHistory } from "./history";
import { MOCK_IMAGES, MOCK_PROJECT_COVERS } from "./images";
import { BusinessError } from "@/lib/api/client";

// ── 시드 ───────────────────────────────────────────────────────
// 활성 1개 (2026 봄 다이어트). 06 폼 mock이 close하면 globalThis에서 제거되며
// 이후 02 화면이 NoActiveProject 분기로 자연 전환된다.
const ACTIVE_SEED: Project = {
  id: "mock-project-active-001",
  name: "2026 봄 다이어트",
  startDate: "2026-02-01",
  endDate: "2026-04-30",
  coverImagePath: MOCK_IMAGES.coverSpring,
  status: "active",
};

// 종료 프로젝트(03-history 재사용 대비) — id 기반 조회.
// 06-projects-form의 종료 프로젝트 편집 케이스(`/projects/mock-project-winter-2025/edit`)에서도 사용.
export const MOCK_COMPLETED_PROJECTS: Project[] = [
  {
    id: "mock-project-winter-2025",
    name: "2025 겨울 다이어트",
    startDate: "2025-11-01",
    endDate: "2026-01-31",
    coverImagePath: MOCK_IMAGES.coverWinter,
    status: "completed",
  },
];

// ── globalThis 싱글턴 ──────────────────────────────────────────
const ACTIVE_KEY = "__SWEETBOOK_ACTIVE_PROJECT__" as const;
type ActiveHolder = { [K in typeof ACTIVE_KEY]?: Project | null };
const activeHolder = globalThis as unknown as ActiveHolder;

// 첫 로드: globalThis에 키 자체가 없음 → ACTIVE_SEED의 얕은 복사를 박는다.
// `null`로 명시 설정된 경우(close 후)는 그 null을 그대로 유지 — `??`가 아닌 `in` 체크 이유.
function getActiveSlot(): Project | null {
  if (!(ACTIVE_KEY in activeHolder)) {
    activeHolder[ACTIVE_KEY] = { ...ACTIVE_SEED };
  }
  return activeHolder[ACTIVE_KEY] ?? null;
}

function setActiveSlot(next: Project | null): void {
  activeHolder[ACTIVE_KEY] = next;
}

// 외부 호환 — 02·03·04·05·08·09는 이 상수를 import해서 활성 프로젝트의 모양을 본다.
// 단, getter처럼 동작하지 않는 module-level export라 mutation 직후의 새 값은 못 본다는 한계가 있다.
// (02·08·09·home 등은 모두 page.tsx가 `getActiveProject()`/`findMockProject()`를 RSC에서
//  매번 호출하므로 사실상 문제 없음 — 본 export는 객체 참조용 fallback.)
//
// 단, 09-admin이 직접 `MOCK_ACTIVE_PROJECT.name`을 PROJECT_BY_ID 맵 빌드에 쓰므로,
// 활성 프로젝트의 id가 변하지 않는 한 이름·기간이 바뀌어도 mapping에는 영향 없음.
export const MOCK_ACTIVE_PROJECT: Project = ACTIVE_SEED;

// ── 조회 ───────────────────────────────────────────────────────
// 활성 프로젝트 조회. close 후엔 null. 06-projects-form 진입 NewBlocked 판정의 단일 진실.
export function getActiveProjectMock(): Project | null {
  return getActiveSlot();
}

// id로 단건 조회. 활성 + 종료 + 03-history 풀(+ 06에서 닫혀 archive된 책)까지 모두 시야에 둔다.
export function findMockProject(id: string): Project | null {
  const active = getActiveSlot();
  if (active && active.id === id) return active;
  const fromCompleted = MOCK_COMPLETED_PROJECTS.find((p) => p.id === id);
  if (fromCompleted) return fromCompleted;
  // history 풀 — 시드 + 06에서 닫혀 push된 archive 모두 포함.
  const fromHistory = findHistoryBook(id);
  if (fromHistory) {
    // CompletedProjectListItem은 Project를 상속하지만 latestOrderStatus를 떼고 Project로 노출.
    const { id: pid, name, startDate, endDate, coverImagePath, status } = fromHistory;
    return { id: pid, name, startDate, endDate, coverImagePath, status };
  }
  return null;
}

// ── mutation: 생성 ─────────────────────────────────────────────
// `POST /projects` mock. 활성이 이미 있으면 409 시뮬 — 클라이언트 NewBlocked 사후 분기 검증.
export async function mockCreateProject(
  input: CreateProjectInput,
): Promise<Project> {
  await delay();
  if (getActiveSlot() !== null) {
    throw new BusinessError(
      "ACTIVE_PROJECT_ALREADY_EXISTS",
      409,
      "이미 펼쳐둔 책이 있어요. 한 번에 한 권만 쓸 수 있어요.",
    );
  }
  // ID는 시연용 임시 — 실 백엔드는 cuid 발급.
  const next: Project = {
    id: `mock-project-${Date.now()}`,
    name: input.name,
    startDate: input.startDate,
    endDate: input.endDate,
    coverImagePath: input.coverImagePath ?? null,
    status: "active",
  };
  setActiveSlot(next);
  return next;
}

// ── mutation: 편집 ─────────────────────────────────────────────
// `PATCH /projects/{id}` mock — 활성·종료 모두 수정 가능.
// 기간 축소 시 `?case=range-shrink` 케이스 토글에서 422 시뮬 — minimumRange 동봉.
export async function mockUpdateProject(
  id: string,
  input: UpdateProjectInput,
  caseId?: string,
): Promise<Project> {
  await delay();
  const target = findMockProject(id);
  if (!target) {
    throw new BusinessError("PROJECT_NOT_FOUND", 404, "책을 찾을 수 없어요.");
  }

  // 422 시뮬 — `?case=range-shrink` 진입 시 PATCH 첫 호출은 무조건 RANGE_SHRINK_ORPHANS_RECORDS.
  // 자동 보정 버튼이 minimumRange로 폼을 갱신하면 두 번째 호출은 정상 통과.
  if (caseId === "range-shrink") {
    const min: MinimumRange = mockMinimumRangeOf(target);
    const newStart = input.startDate ?? target.startDate;
    const newEnd = input.endDate ?? target.endDate;
    if (newStart > min.startDate || newEnd < min.endDate) {
      throw new BusinessError(
        "RANGE_SHRINK_ORPHANS_RECORDS",
        422,
        `기록이 있는 날짜 바깥으로는 줄일 수 없어요. ${min.startDate} ~ ${min.endDate} 범위 안에서 다시 골라 주세요.`,
        { minimumRange: min },
      );
    }
  }

  // 활성 프로젝트면 globalThis 슬롯에 반영 (02·03·05 회귀에 그대로 노출).
  // 종료 프로젝트면 mutation은 하지 않고 응답만 반환 — 03·04·08·09는 별도 풀에서 조회하기 때문.
  const merged: Project = {
    ...target,
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
    ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
    ...(input.coverImagePath !== undefined
      ? { coverImagePath: input.coverImagePath }
      : {}),
  };
  if (target.status === "active") {
    setActiveSlot(merged);
  }
  return merged;
}

// ── mutation: 수동 종료 ─────────────────────────────────────────
// `PATCH /projects/{id}/close` mock — active → completed 단방향 전이 (ERD §6).
export async function mockCloseProject(id: string): Promise<Project> {
  await delay();
  const active = getActiveSlot();
  if (!active || active.id !== id) {
    throw new BusinessError("PROJECT_NOT_FOUND", 404, "책을 찾을 수 없어요.");
  }
  if (active.status !== "active") {
    throw new BusinessError(
      "PROJECT_ALREADY_CLOSED",
      409,
      "이미 닫힌 책이에요.",
    );
  }
  // 슬롯을 null로 비움 — 이후 02-project는 NoActiveProject로, 06 NewBlocked는 풀림.
  setActiveSlot(null);
  const closed: Project = { ...active, status: "completed" };
  // 03-history 풀에 archive — /history/{id} 진입과 카드 그리드에서 자연스럽게 노출.
  // latestOrderStatus는 새로 닫힌 책에 아직 주문이 없으므로 null.
  pushClosedToHistory({ ...closed, latestOrderStatus: null });
  return closed;
}

// ── mutation: 표지 임시 업로드 ───────────────────────────────────
// `POST /projects/cover-image` mock. 200ms 후 Unsplash 표지 풀의 URL 반환.
// "fail" 포함 파일명은 throw — PhotoUploader 재시도 검증 (05-entry uploadMockMealImage와 동일 정책).
export async function mockUploadCoverImage(
  file: File,
): Promise<{ coverImagePath: string }> {
  await delay(200);
  if (file.name.toLowerCase().includes("fail")) {
    // 백엔드 ErrorCode에 일반 업로드 실패 매칭 항목 없음(FILE_TOO_LARGE/INVALID_FILE_TYPE만).
    // 호출자(cover-uploader)는 message만 사용하므로 정합 정렬용 generic 코드.
    throw new BusinessError("HTTP_ERROR", 500, "표지 올리기에 실패했어요.");
  }
  const seed = seedFromFile(file);
  const idx =
    ((seed % MOCK_PROJECT_COVERS.length) + MOCK_PROJECT_COVERS.length) %
    MOCK_PROJECT_COVERS.length;
  return { coverImagePath: MOCK_PROJECT_COVERS[idx] };
}

// ── 헬퍼 ───────────────────────────────────────────────────────
// 활성 프로젝트의 기록 풀(`lib/mock/entries.ts`) 첫·마지막 기록 날짜를 반환.
// `?case=range-shrink` 시뮬에 사용. 종료 프로젝트는 자체 기록 mock이 없으므로
// "전체 기간"을 minimumRange로 두어 어떤 축소도 거부 (시연 단순화).
function mockMinimumRangeOf(p: Project): MinimumRange {
  if (p.id === "mock-project-active-001") {
    // entries.ts에 정의된 활성 프로젝트 기록 풀 첫·마지막 날짜.
    return { startDate: "2026-02-01", endDate: "2026-04-26" };
  }
  return { startDate: p.startDate, endDate: p.endDate };
}

function seedFromFile(file: File): number {
  let s = 0;
  for (let i = 0; i < file.name.length; i++) {
    s = (s * 31 + file.name.charCodeAt(i)) >>> 0;
  }
  s += file.size;
  return s;
}

function delay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
