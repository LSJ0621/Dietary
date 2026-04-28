import { OrderStatus, Project, ProjectStatus } from '@prisma/client';

/**
 * 응답 직렬화 형태 (docs/api/01-project.md §"응답 스키마 — Project").
 *
 * 핵심:
 * - deletedAt, updatedAt 은 응답에서 제외 (api/README §3.2)
 * - startDate, endDate 는 YYYY-MM-DD 문자열로 변환 (Prisma @db.Date → JS Date → toISOString().slice(0,10))
 * - createdAt 은 ISO 8601 UTC
 *
 * 03-history.md §11 BE-Hist-1: 목록 응답 항목에 가장 최근 주문 상태(`latestOrderStatus`)를
 * 노출. 주문이 0건이면 null. 카드별 N+1 호출 회피를 위해 service가 한 번의 일괄 조회로 산출.
 * 단건 조회(#3·#4 응답)에서는 사용하지 않으므로 옵셔널.
 */
export interface ProjectResponseDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  coverImagePath: string | null;
  createdAt: string;
  // BE-Hist-1 — 목록(#2) 응답에만 부여. 주문 0건이면 null.
  latestOrderStatus?: OrderStatus | null;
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
 *
 * 두 번째 인자 latestOrderStatus는 목록(#2)에서만 전달. 단건 조회 경로는 생략.
 *  - undefined  → 응답에서 키 자체 누락 (단건 조회)
 *  - null       → "주문 없음"의 명시적 표현 (목록 카드)
 *  - OrderStatus → 가장 최근 주문 상태
 */
export function toProjectResponse(
  project: Project,
  latestOrderStatus?: OrderStatus | null,
): ProjectResponseDto {
  const base: ProjectResponseDto = {
    id: project.id,
    name: project.name,
    startDate: formatDateOnly(project.startDate),
    endDate: formatDateOnly(project.endDate),
    status: project.status,
    coverImagePath: project.coverImagePath,
    createdAt: project.createdAt.toISOString(),
  };
  // 목록 경로에서만 키 추가 — 단건 조회는 응답 모양을 유지(undefined → key 미포함)
  if (latestOrderStatus !== undefined) {
    base.latestOrderStatus = latestOrderStatus;
  }
  return base;
}
