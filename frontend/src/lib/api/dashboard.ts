import type { DashboardResponse } from "@/lib/types/dashboard";
import { getMockDashboard } from "@/lib/mock/dashboard";
import { apiFetch, shouldUseMock } from "./client";

/**
 * 대시보드 진입 시 1회 호출.
 * - 현재는 mock 단계 — `caseId`로 4 케이스(A/B/C/D) 시연 가능.
 * - 백엔드 붙이면 `shouldUseMock()` 분기만 자연스럽게 dead branch 처리.
 */
export async function fetchDashboard(
  caseId?: string,
): Promise<DashboardResponse> {
  if (shouldUseMock()) {
    return getMockDashboard(caseId);
  }
  const res = await apiFetch("/dashboard");
  return (await res.json()) as DashboardResponse;
}
