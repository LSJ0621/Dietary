import type { RecentEntry } from "@/lib/types/dashboard";
import { MOCK_RECENT_ENTRIES } from "@/lib/mock/recent-entries";
import { apiFetch, shouldUseMock } from "./client";

export async function fetchRecentEntries(
  projectId: string,
  limit: number = 5,
): Promise<RecentEntry[]> {
  if (shouldUseMock()) {
    return MOCK_RECENT_ENTRIES.slice(0, limit);
  }
  const res = await apiFetch(
    `/projects/${projectId}/entries?limit=${limit}`,
  );
  const data = (await res.json()) as { items: RecentEntry[] };
  return data.items;
}
