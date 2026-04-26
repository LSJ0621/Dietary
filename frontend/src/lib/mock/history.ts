// 03-history 화면 mock — 종료 프로젝트 15건.
// 04-book-preview의 MOCK_COMPLETED_BOOKS 6건을 그대로 흡수 + 9건 추가.
// 같은 ID·표지·이름을 유지해 "/history → /book-preview?projectId=..." 진입이 동일 책으로 이어짐.
// 정렬: endDate 내림차순 (최근 종료 먼저). 03-history.md §6 출처 매핑.

import type { CompletedProjectListItem } from "@/lib/types/history";
import { MOCK_COMPLETED_BOOKS } from "./completed-projects";
import { MOCK_PROJECT_COVERS } from "./images";

function pickCover(idx: number): string {
  return MOCK_PROJECT_COVERS[idx % MOCK_PROJECT_COVERS.length];
}

// 03-history 추가 9건 — 04에 없는 더 옛날의 책장.
// latestOrderStatus 분포(전체 15건 기준): null 4 / pending 3 / processing 2 / completed 5 / cancelled 1
// 각 상태가 한 화면 안에서 모두 보이도록 안배 (00-layout §6.2 칩 색 검증용).
const EXTRA_BOOKS: CompletedProjectListItem[] = [
  {
    id: "mock-project-summer-2024",
    name: "2024 여름 첫 도전",
    startDate: "2024-05-01",
    endDate: "2024-07-31",
    coverImagePath: pickCover(0),
    status: "completed",
    latestOrderStatus: "completed",
  },
  {
    id: "mock-project-spring-2024",
    name: "2024 봄 가벼운 한 권",
    startDate: "2024-03-01",
    endDate: "2024-04-30",
    coverImagePath: pickCover(2),
    status: "completed",
    latestOrderStatus: "pending",
  },
  {
    id: "mock-project-winter-2023",
    name: "2023 겨울 결심",
    startDate: "2023-12-01",
    endDate: "2024-02-29",
    coverImagePath: pickCover(1),
    status: "completed",
    latestOrderStatus: null, // placeholder — 칩 미노출 검증
  },
  {
    id: "mock-project-fall-2023",
    name: "2023 가을 한 줄",
    startDate: "2023-09-01",
    endDate: "2023-11-30",
    coverImagePath: pickCover(4),
    status: "completed",
    latestOrderStatus: "completed",
  },
  {
    id: "mock-project-summer-2023",
    name: "2023 여름 휴가 정리",
    startDate: "2023-06-01",
    endDate: "2023-08-31",
    coverImagePath: null, // 표지 placeholder 검증 (총 2건)
    status: "completed",
    latestOrderStatus: "processing",
  },
  {
    id: "mock-project-spring-2023",
    name: "2023 봄 첫 책",
    startDate: "2023-03-01",
    endDate: "2023-05-31",
    coverImagePath: pickCover(3),
    status: "completed",
    latestOrderStatus: "completed",
  },
  {
    id: "mock-project-winter-2022",
    name: "2022 겨울 한 줄",
    startDate: "2022-12-01",
    endDate: "2023-02-28",
    coverImagePath: pickCover(0),
    status: "completed",
    latestOrderStatus: "cancelled",
  },
  {
    id: "mock-project-fall-2022",
    name: "2022 가을 정리",
    startDate: "2022-09-01",
    endDate: "2022-11-30",
    coverImagePath: pickCover(2),
    status: "completed",
    latestOrderStatus: "pending",
  },
  {
    id: "mock-project-summer-2022",
    name: "2022 여름 첫 한 권",
    startDate: "2022-06-01",
    endDate: "2022-08-31",
    coverImagePath: pickCover(1),
    status: "completed",
    latestOrderStatus: "pending",
  },
];

// 04 mock(6건)의 latestOrderStatus 매핑 — id 기반.
// 04 mock 자체는 latestOrderStatus 필드가 없으므로(타입이 Project) 본 화면이 덧씌움.
// 분포: completed 3 / processing 1 / null 2 (4건은 위 EXTRA에서 추가됨)
const STATUS_BY_ID: Record<string, CompletedProjectListItem["latestOrderStatus"]> = {
  "mock-project-winter-2025": "completed",
  "mock-project-fall-2025": "processing",
  "mock-project-summer-2025": "completed",
  "mock-project-spring-2025": null,
  "mock-project-winter-2024": "completed",
  "mock-project-fall-2024": null,
};

// 04 6건 + 추가 9건 = 15건. endDate 내림차순.
export const MOCK_HISTORY_BOOKS: CompletedProjectListItem[] = [
  ...MOCK_COMPLETED_BOOKS.map<CompletedProjectListItem>((p) => ({
    ...p,
    latestOrderStatus: STATUS_BY_ID[p.id] ?? null,
  })),
  ...EXTRA_BOOKS,
].sort((a, b) => b.endDate.localeCompare(a.endDate));

// 페이지네이션 시뮬 — 12개 단위.
export function listMockHistory(
  offset: number,
  limit: number,
): { total: number; items: CompletedProjectListItem[] } {
  const total = MOCK_HISTORY_BOOKS.length;
  const items = MOCK_HISTORY_BOOKS.slice(offset, offset + limit);
  return { total, items };
}
