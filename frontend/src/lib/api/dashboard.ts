import type { DashboardResponse } from "@/lib/types/dashboard";
import { apiFetch } from "./client";

/**
 * 대시보드 진입 시 1회 호출.
 * - `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
 *   (호환을 위해 시그니처는 유지)
 */
export async function fetchDashboard(
  _caseId?: string,
): Promise<DashboardResponse> {
  void _caseId;
  const res = await apiFetch("/dashboard");
  return (await res.json()) as DashboardResponse;
}
