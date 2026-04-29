import type { DashboardResponse } from "@/lib/types/dashboard";
import { apiFetch } from "./client";

// 대시보드 진입 시 1회 호출.
export async function fetchDashboard(): Promise<DashboardResponse> {
  const res = await apiFetch("/dashboard");
  return (await res.json()) as DashboardResponse;
}
