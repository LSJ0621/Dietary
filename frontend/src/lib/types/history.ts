// 03-history 화면 전용 타입.
// 백엔드 Response DTO와 1:1 미러 (수동 동기화 — frontend.md §4.2).
// `GET /projects?status=completed` 응답 — 현재는 Project와 동일 모양이며,
// 추후 화면 전용 보강 필드가 필요해지면 본 파일에서 확장한다.

import type { Project } from "./project";

// /projects?status=completed 응답 항목 — 현재 Project와 동일 모양
export type CompletedProjectListItem = Project;

// `GET /projects?status=completed&limit=12&offset=0` 응답 모양
export interface CompletedProjectListResponse {
  total: number;
  items: CompletedProjectListItem[];
}
