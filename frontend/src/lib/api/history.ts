// 03-history 화면이 호출하는 API 래퍼.

import type { CompletedProjectListResponse } from "@/lib/types/history";
import { apiFetch } from "./client";

// `GET /projects?status=completed&limit=&offset=`
export async function listCompletedProjects(
  offset = 0,
  limit = 12,
): Promise<CompletedProjectListResponse> {
  const res = await apiFetch(
    `/projects?status=completed&limit=${limit}&offset=${offset}`,
  );
  return (await res.json()) as CompletedProjectListResponse;
}
