import { Project, ProjectStatus } from '@prisma/client';

/**
 * 응답 직렬화 형태 (docs/api/01-project.md §"응답 스키마 — Project").
 *
 * 핵심:
 * - deletedAt, updatedAt 은 응답에서 제외 (api/README §3.2)
 * - startDate, endDate 는 YYYY-MM-DD 문자열로 변환 (Prisma @db.Date → JS Date → toISOString().slice(0,10))
 * - createdAt 은 ISO 8601 UTC
 */
export interface ProjectResponseDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  coverImagePath: string | null;
  createdAt: string;
}

/**
 * Prisma Date(@db.Date) → 'YYYY-MM-DD' 문자열.
 * @db.Date 컬럼은 UTC 자정 기준 Date 객체로 반환되므로 toISOString 슬라이스로 안전.
 */
export function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Prisma Project → 응답 DTO 변환.
 * 응답에서 노출하면 안 되는 필드(deletedAt·updatedAt)는 자연스럽게 누락됨.
 */
export function toProjectResponse(project: Project): ProjectResponseDto {
  return {
    id: project.id,
    name: project.name,
    startDate: formatDateOnly(project.startDate),
    endDate: formatDateOnly(project.endDate),
    status: project.status,
    coverImagePath: project.coverImagePath,
    createdAt: project.createdAt.toISOString(),
  };
}
