// 03-history 화면이 호출하는 API 래퍼 — mock 단계.
// 백엔드 붙으면 shouldUseMock() 분기만 dead branch가 되어 자연스럽게 정리.

import type { CompletedProjectListResponse } from "@/lib/types/history";
import { listMockHistory } from "@/lib/mock/history";
import { apiFetch, shouldUseMock } from "./client";

// `GET /projects?status=completed&limit=&offset=`
// caseId === "empty" — 종료 0건 (Empty 분기 검증)
export async function listCompletedProjects(
  offset = 0,
  limit = 12,
  caseId?: string,
): Promise<CompletedProjectListResponse> {
  if (shouldUseMock()) {
    if (caseId === "empty") return { total: 0, items: [] };
    return listMockHistory(offset, limit);
  }
  const res = await apiFetch(
    `/projects?status=completed&limit=${limit}&offset=${offset}`,
  );
  return (await res.json()) as CompletedProjectListResponse;
}
