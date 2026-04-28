// 07-projects-list — `/projects` 통합 목록이 호출하는 API 래퍼 (mock 단계).
// 백엔드 단계에서는 `GET /projects?limit=&offset=` (status 필터 없음) 응답을 그대로 매핑.
//
// 활성 first + endDate desc 정렬은 mock 단계 클라이언트 책임 (명세 §11 BE-PL1 박제).
// 백엔드가 `sort=active-first`를 박제하면 본 함수의 정렬 부분만 dead code가 됨.

import type { Project } from "@/lib/types/project";
import { getActiveProjectMock } from "@/lib/mock/project";
import { getMergedHistory } from "@/lib/mock/history";
import { apiFetch, shouldUseMock } from "./client";

// 통합 카드 1건 — 표시용 최소 필드. 명세 §5.2 (표지/뱃지/이름/기간).
// 03-history와 달리 latestOrderStatus는 미노출 — 카드 본체가 status 분기 라우팅만 책임.
// (Project 자체가 표시 필드 + status를 다 가지므로 alias)
export type ProjectListItem = Project;

export interface ProjectListResponse {
  total: number; // 활성 + 종료 합계
  activeCount: number; // 보조 텍스트 0/1/N 분기에 사용
  completedCount: number;
  items: ProjectListItem[]; // offset~offset+limit 슬라이스. 활성 first + endDate desc.
}

// `GET /projects?limit=12&offset=0` (status 필터 없음 — 전체)
// caseId === "empty" — 활성 0 + 종료 0 시뮬 (Empty 분기 검증)
//
// 백엔드 정합 — 백엔드 `GET /projects`는 `{ total, items }`만 반환한다(activeCount/completedCount X).
// 보조 텍스트의 0/1/N 분기를 위해 status별 total을 얻어야 하므로,
// 백엔드 모드에서는 ① 본 페이지 목록 + ② active 카운트(`?status=active&limit=1`) +
// ③ completed 카운트(`?status=completed&limit=1`) 세 호출을 병렬 실행 후 평면화.
// (limit=1은 페이로드 최소화 — total만 사용)
export async function listAllProjects(
  offset = 0,
  limit = 12,
  caseId?: string,
): Promise<ProjectListResponse> {
  if (shouldUseMock()) {
    if (caseId === "empty") {
      return { total: 0, activeCount: 0, completedCount: 0, items: [] };
    }
    return buildMockResponse(offset, limit);
  }
  const [pageRes, activeRes, completedRes] = await Promise.all([
    apiFetch(`/projects?limit=${limit}&offset=${offset}`),
    apiFetch(`/projects?status=active&limit=1`),
    apiFetch(`/projects?status=completed&limit=1`),
  ]);
  const page = (await pageRes.json()) as {
    total: number;
    items: ProjectListItem[];
  };
  const activeBody = (await activeRes.json()) as { total: number };
  const completedBody = (await completedRes.json()) as { total: number };
  return {
    total: page.total,
    activeCount: activeBody.total,
    completedCount: completedBody.total,
    items: page.items,
  };
}

// mock 합성 — 활성 1건 + 종료 N건을 활성 first 정렬로 통합.
// 활성은 기간과 무관하게 첫 자리 (명세 §5.4).
function buildMockResponse(
  offset: number,
  limit: number,
): ProjectListResponse {
  const active = getActiveProjectMock();
  // CompletedProjectListItem은 Project를 상속 — 추가 필드(latestOrderStatus)는 떼서 통합.
  const completed = getMergedHistory().map<ProjectListItem>(
    ({ id, name, startDate, endDate, coverImagePath, status }) => ({
      id,
      name,
      startDate,
      endDate,
      coverImagePath,
      status,
    }),
  );

  // 종료 풀은 이미 endDate desc 정렬돼 들어옴(history.ts §getMergedHistory).
  // 활성은 첫 자리에 박는다.
  const merged: ProjectListItem[] = active ? [active, ...completed] : completed;

  const total = merged.length;
  const activeCount = active ? 1 : 0;
  const completedCount = completed.length;
  const items = merged.slice(offset, offset + limit);
  return { total, activeCount, completedCount, items };
}
