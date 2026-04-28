// 03-history 화면이 호출하는 API 래퍼.

import type { CompletedProjectListResponse } from "@/lib/types/history";
import { apiFetch } from "./client";

// `GET /projects?status=completed&limit=&offset=`
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
// (호출자 시그니처 호환을 위해 유지)
export async function listCompletedProjects(
  offset = 0,
  limit = 12,
  _caseId?: string,
): Promise<CompletedProjectListResponse> {
  void _caseId;
  const res = await apiFetch(
    `/projects?status=completed&limit=${limit}&offset=${offset}`,
  );
  return (await res.json()) as CompletedProjectListResponse;
}
