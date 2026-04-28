import type { RecentEntry } from "@/lib/types/dashboard";
import { apiFetch } from "./client";

export async function fetchRecentEntries(
  projectId: string,
  limit: number = 5,
): Promise<RecentEntry[]> {
  const res = await apiFetch(
    `/projects/${projectId}/entries?limit=${limit}`,
  );
  const data = (await res.json()) as { items: RecentEntry[] };
  return data.items;
}
