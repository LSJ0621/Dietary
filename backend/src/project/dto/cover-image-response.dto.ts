/**
 * POST /projects/cover-image 응답 (docs/api/01-project.md §7).
 *
 * 응답 키는 도메인 문서(§7)가 SoT — `coverImagePath` 그대로 사용.
 * (api/README §3.5의 일반형 `imagePath`보다 도메인 문서가 우선한다.)
 *
 * 클라이언트는 이 값을 그대로 POST/PATCH /projects 본문 `coverImagePath`에 실어
 * 자원 ID 없는 임시 파일을 실제 프로젝트에 연결한다.
 */
export interface CoverImageResponseDto {
  coverImagePath: string;
}
