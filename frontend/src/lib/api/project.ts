// 02-project / 03-history / 04-book-preview / 05-entry / 06-projects-form 화면이 호출하는 API 래퍼.

import type {
  CalendarResponse,
  DailyEntry,
  EntryListResponse,
  Project,
} from "@/lib/types/project";
import type {
  CoverImageUploadResponse,
  CreateProjectInput,
  UpdateProjectInput,
} from "@/lib/types/project-form";
import { apiFetch, BusinessError } from "./client";

// `GET /projects/active` — 활성 프로젝트 단건 또는 null.
// 백엔드는 활성 없으면 404 NO_ACTIVE_PROJECT를 던지므로 catch해서 null로 매핑 (NoActive 분기).
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function getActiveProject(
  _caseId?: string,
): Promise<Project | null> {
  void _caseId;
  try {
    const res = await apiFetch("/projects/active");
    return (await res.json()) as Project;
  } catch (err) {
    if (err instanceof BusinessError && err.code === "NO_ACTIVE_PROJECT") {
      return null;
    }
    throw err;
  }
}

// `GET /projects/{id}` — 03-history·05-entry·06-edit 진입 prefill
export async function getProject(id: string): Promise<Project> {
  const res = await apiFetch(`/projects/${id}`);
  return (await res.json()) as Project;
}

// `GET /projects/{id}/entries/{date}` — 특정 날짜 단건. 404(ENTRY_NOT_FOUND)면 null (EmptyDate 분기).
// api/entry.ts:getEntry와 동일 동작 — 두 함수가 같은 라우트를 쓰므로 동작 정합 필수.
export async function getEntry(
  projectId: string,
  date: string,
): Promise<DailyEntry | null> {
  try {
    const res = await apiFetch(`/projects/${projectId}/entries/${date}`);
    return (await res.json()) as DailyEntry;
  } catch (err) {
    if (err instanceof BusinessError && err.code === "ENTRY_NOT_FOUND") {
      return null;
    }
    throw err;
  }
}

// `GET /projects/{id}/calendar?month=YYYY-MM` — 월별 마커
export async function getCalendar(
  projectId: string,
  month: string,
): Promise<CalendarResponse> {
  const res = await apiFetch(
    `/projects/${projectId}/calendar?month=${month}`,
  );
  return (await res.json()) as CalendarResponse;
}

// `GET /projects/{id}/entries?limit=&offset=` — 카드 리스트
export async function listEntries(
  projectId: string,
  opts?: { limit?: number; offset?: number },
): Promise<EntryListResponse> {
  const limit = opts?.limit ?? 31;
  const offset = opts?.offset ?? 0;
  const res = await apiFetch(
    `/projects/${projectId}/entries?limit=${limit}&offset=${offset}`,
  );
  return (await res.json()) as EntryListResponse;
}

// `DELETE /projects/{id}/entries/{date}` — 삭제 (Server Action에서 호출 예정)
export async function deleteEntry(
  projectId: string,
  date: string,
): Promise<void> {
  await apiFetch(`/projects/${projectId}/entries/${date}`, {
    method: "DELETE",
  });
}

// ── 06-projects-form: create / update / close / cover upload ───

// `POST /projects` — 새 프로젝트 생성. 활성 1개 제약 위반 시 409 throw.
export async function createProject(
  input: CreateProjectInput,
): Promise<Project> {
  const res = await apiFetch("/projects", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return (await res.json()) as Project;
}

// `PATCH /projects/{id}` — 부분 갱신. 422 RANGE_SHRINK_ORPHANS_RECORDS 안전망.
// `caseId` 파라미터는 시연 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function updateProject(
  id: string,
  input: UpdateProjectInput,
  _caseId?: string,
): Promise<Project> {
  void _caseId;
  const res = await apiFetch(`/projects/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return (await res.json()) as Project;
}

// `PATCH /projects/{id}/close` — 활성 → 종료 단방향 전이.
export async function closeProject(id: string): Promise<Project> {
  const res = await apiFetch(`/projects/${id}/close`, {
    method: "PATCH",
  });
  return (await res.json()) as Project;
}

// `POST /projects/cover-image` — 표지 임시 업로드 (multipart).
export async function uploadCoverImage(
  file: File,
): Promise<CoverImageUploadResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiFetch("/projects/cover-image", {
    method: "POST",
    body: form,
  });
  return (await res.json()) as CoverImageUploadResponse;
}
