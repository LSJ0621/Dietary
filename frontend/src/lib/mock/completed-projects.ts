// 04-book-preview "다른 책 보기" Select + (향후) 03-history 카드 그리드 공유 mock.
// 종료 프로젝트 6개. 02-project mock의 단일 종료 프로젝트(2025 겨울)도 흡수.

import type { Project } from "@/lib/types/project";
import { MOCK_PROJECT_COVERS } from "./images";

// 결정 가능한 표지 회전 — 인덱스 → URL
function pickCover(idx: number): string {
  return MOCK_PROJECT_COVERS[idx % MOCK_PROJECT_COVERS.length];
}

// 종료 프로젝트 — endDate 내림차순으로 정렬해 둠 (자동 선택 §3.1 ②와 일치)
export const MOCK_COMPLETED_BOOKS: Project[] = [
  {
    id: "mock-project-winter-2025",
    name: "2025 겨울 다이어트",
    startDate: "2025-11-01",
    endDate: "2026-01-31",
    coverImagePath: pickCover(0),
    status: "completed",
  },
  {
    id: "mock-project-fall-2025",
    name: "2025 가을 컨디션 회복",
    startDate: "2025-08-15",
    endDate: "2025-10-31",
    coverImagePath: pickCover(4),
    status: "completed",
  },
  {
    id: "mock-project-summer-2025",
    name: "2025 여름 가벼운 한 권",
    startDate: "2025-06-01",
    endDate: "2025-08-14",
    coverImagePath: pickCover(2),
    status: "completed",
  },
  {
    id: "mock-project-spring-2025",
    name: "2025 봄 첫 다이어트",
    startDate: "2025-03-01",
    endDate: "2025-05-31",
    coverImagePath: pickCover(1),
    status: "completed",
  },
  {
    id: "mock-project-winter-2024",
    name: "2024 겨울 정리",
    startDate: "2024-11-01",
    endDate: "2025-02-28",
    coverImagePath: pickCover(3),
    status: "completed",
  },
  {
    id: "mock-project-fall-2024",
    name: "2024 가을 한 줄",
    startDate: "2024-08-01",
    endDate: "2024-10-31",
    coverImagePath: null, // placeholder 검증
    status: "completed",
  },
];

export function findCompletedBook(id: string): Project | null {
  return MOCK_COMPLETED_BOOKS.find((p) => p.id === id) ?? null;
}
