// 02-project 화면이 의존하는 활성 프로젝트 mock.
// 홈 mock(dashboard.ts)과 기간을 일치시켜 두 화면이 같은 책을 가리키게 함.

import type { Project } from "@/lib/types/project";
import { MOCK_IMAGES } from "./images";

export const MOCK_ACTIVE_PROJECT: Project = {
  id: "mock-project-active-001",
  name: "2026 봄 다이어트",
  startDate: "2026-02-01",
  endDate: "2026-04-30",
  coverImagePath: MOCK_IMAGES.coverSpring,
  status: "active",
};

// 종료 프로젝트(03-history 재사용 대비) — id 기반 조회
export const MOCK_COMPLETED_PROJECTS: Project[] = [
  {
    id: "mock-project-winter-2025",
    name: "2025 겨울 다이어트",
    startDate: "2025-11-01",
    endDate: "2026-01-31",
    coverImagePath: MOCK_IMAGES.coverWinter,
    status: "completed",
  },
];

export function findMockProject(id: string): Project | null {
  if (id === MOCK_ACTIVE_PROJECT.id) return MOCK_ACTIVE_PROJECT;
  return MOCK_COMPLETED_PROJECTS.find((p) => p.id === id) ?? null;
}
