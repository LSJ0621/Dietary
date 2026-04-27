// 06-projects-form — 프로젝트 생성·편집 폼이 사용하는 타입.
// 백엔드 API 01 §1·§5·§7 응답·본문과 1:1 미러 (수동 동기화).

// 폼 상태(create/edit 공용 — 단일 출처)
// startDate·endDate는 input[type=date] 호환 ISO("YYYY-MM-DD"), 미입력 시 빈 문자열.
export interface ProjectFormValues {
  name: string;
  startDate: string;
  endDate: string;
  // null = 표지 없음. ""은 사용하지 않는다 (공백 vs 명시적 제거 구분 위해).
  coverImagePath: string | null;
}

// 표지 임시 업로드 응답 — `POST /projects/cover-image`
export interface CoverImageUploadResponse {
  coverImagePath: string;
}

// 422 RANGE_SHRINK_ORPHANS_RECORDS 응답에 동봉되는 보정 가능한 최소 범위.
// `MockBusinessError.detail`로 함께 던져 인라인 안전망 + 자동 보정 버튼이 사용한다.
export interface MinimumRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;
}

// `POST /projects` / `PATCH /projects/{id}` 본문 (Partial은 PATCH 한정).
export interface CreateProjectInput {
  name: string;
  startDate: string;
  endDate: string;
  coverImagePath?: string | null;
}

// PATCH는 PartialType — 모든 필드 선택. 단 1개 이상 필수.
export type UpdateProjectInput = Partial<CreateProjectInput>;
