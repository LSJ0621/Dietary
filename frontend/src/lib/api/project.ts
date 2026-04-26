// 02-project 화면이 호출하는 API 래퍼 — mock 단계.
// 백엔드 붙으면 shouldUseMock() 분기만 dead branch가 되어 자연스럽게 정리.

import type {
  CalendarResponse,
  DailyEntry,
  EntryListResponse,
  Project,
} from "@/lib/types/project";
import {
  MOCK_ACTIVE_PROJECT,
  findMockProject,
} from "@/lib/mock/project";
import { findEntryByDate, listMockEntries } from "@/lib/mock/entries";
import { getMockCalendar } from "@/lib/mock/calendar";
import { apiFetch, shouldUseMock } from "./client";

// `GET /projects/active` — 활성 프로젝트 단건 또는 null
export async function getActiveProject(
  caseId?: string,
): Promise<Project | null> {
  if (shouldUseMock()) {
    // 케이스 토글 — `?case=no-active` 진입 시 null 반환 (NoActive 분기 검증)
    if (caseId === "no-active") return null;
    return MOCK_ACTIVE_PROJECT;
  }
  const res = await apiFetch("/projects/active");
  if (res.status === 404) return null;
  return (await res.json()) as Project;
}

// `GET /projects/{id}` — 03-history 재사용 대비 (현 02-project에서는 미사용)
export async function getProject(id: string): Promise<Project> {
  if (shouldUseMock()) {
    const p = findMockProject(id);
    if (!p) throw new Error(`Project not found: ${id}`);
    return p;
  }
  const res = await apiFetch(`/projects/${id}`);
  return (await res.json()) as Project;
}

// `GET /projects/{id}/entries/{date}` — 특정 날짜 단건. 404면 null (EmptyDate 분기)
export async function getEntry(
  projectId: string,
  date: string,
): Promise<DailyEntry | null> {
  if (shouldUseMock()) {
    return findEntryByDate(date);
  }
  const res = await apiFetch(`/projects/${projectId}/entries/${date}`);
  if (res.status === 404) return null;
  return (await res.json()) as DailyEntry;
}

// `GET /projects/{id}/calendar?month=YYYY-MM` — 월별 마커
export async function getCalendar(
  projectId: string,
  month: string,
): Promise<CalendarResponse> {
  if (shouldUseMock()) {
    return getMockCalendar(month);
  }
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
  if (shouldUseMock()) {
    return listMockEntries(limit, offset);
  }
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
  if (shouldUseMock()) {
    // mock 단계에서는 콘솔로만 시뮬. 실제 동작은 백엔드 붙으면 자동.
    console.warn(`[mock] DELETE /projects/${projectId}/entries/${date}`);
    return;
  }
  await apiFetch(`/projects/${projectId}/entries/${date}`, {
    method: "DELETE",
  });
}
