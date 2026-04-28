// 07-projects-list — `/projects` 통합 목록이 호출하는 API 래퍼.
//
// 활성 first + endDate desc 정렬은 백엔드 단계에서도 클라이언트 책임으로 두지 않고
// 백엔드 응답 순서를 그대로 사용한다 (백엔드 sort 정합 단일 진실).

import type { Project } from "@/lib/types/project";
import { apiFetch } from "./client";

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
//
// 백엔드 정합 — 백엔드 `GET /projects`는 `{ total, items }`만 반환한다(activeCount/completedCount X).
// 보조 텍스트의 0/1/N 분기를 위해 status별 total을 얻어야 하므로,
// ① 본 페이지 목록 + ② active 카운트(`?status=active&limit=1`) +
// ③ completed 카운트(`?status=completed&limit=1`) 세 호출을 병렬 실행 후 평면화.
// (limit=1은 페이로드 최소화 — total만 사용)
//
// `caseId` 파라미터는 시연 시나리오 토글 용도였으나, 백엔드 단일 진실 전환으로 무시.
export async function listAllProjects(
  offset = 0,
  limit = 12,
  _caseId?: string,
): Promise<ProjectListResponse> {
  void _caseId;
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
