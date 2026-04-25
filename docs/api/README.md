# API 명세서 — SweetBook

- **문서 버전**: 1.0
- **작성일**: 2026-04-25
- **상태**: SoT(Single Source of Truth) — 백엔드/프론트엔드 병렬 구현 기준

> 이 폴더는 **HTTP API의 단일 관리 지점**이다. PRD는 사용자 시나리오, ERD는 데이터 모델을 다루며, 본 문서들은 두 사이의 계약(요청/응답·상태 코드·검증 규칙)을 명세한다. Swagger 자동 생성을 쓰지 않으므로, 이 명세가 곧 e2e 테스트와 컴포넌트 테스트의 입출력 기준이 된다.

---

## 1. API 개요

| 항목 | 값 |
|------|-----|
| Base URL | `http://localhost:3001/api` (개발 환경) |
| 인증 | **없음** — 단일 유저, 로그인 없음. `/admin` 경로도 동일. |
| 컨텐츠 타입 | 요청·응답 모두 `application/json` (이미지 업로드만 `multipart/form-data`, ZIP 다운로드만 `application/zip`) |
| 시간대 | DB 저장은 UTC, 응답은 ISO 8601 UTC. 클라이언트가 KST로 변환. |
| API 버전 | URL 경로에 버전 없음 (단일 마감 과제 특성상 v1만 존재) |

---

## 2. 로드맵 (문서 인덱스)

| # | 문서 | 다루는 기능 | 자원 |
|---|------|-----------|------|
| 01 | [01-project.md](./01-project.md) | 프로젝트 생성·목록·활성 조회·상세·수동 종료 | `Project` |
| 02 | [02-daily-entry.md](./02-daily-entry.md) | 일일 기록 upsert·조회·삭제 + 끼니 이미지 업로드 | `DailyEntry`, `Meal` |
| 03 | [03-dashboard.md](./03-dashboard.md) | 대시보드 상태(active/completed/empty) 분기 응답 | (조회 전용) |
| 04 | [04-browse.md](./04-browse.md) | 달력 뷰 — 월별 기록 보유 날짜 조회 | `DailyEntry` (조회) |
| 05 | [05-order.md](./05-order.md) | 주문 생성·목록·상세·미리보기·취소 (사용자 시점) | `Order` |
| 06 | [06-admin.md](./06-admin.md) | 관리자 주문 목록·상세·상태 전이(`/admin`) | `Order` |
| 07 | [07-export.md](./07-export.md) | 주문 ZIP 다운로드 (`manifest.json` + `images/`) | `Order` |

---

## 3. 공통 규칙

### 3.1 직렬화

- **필드명**: camelCase (예: `startDate`, `processingAt`, `rangeStart`)
- **날짜**: `YYYY-MM-DD` (예: `"2026-04-20"`)
- **날짜+시각**: ISO 8601 UTC (예: `"2026-04-20T10:30:00.000Z"`)
- **enum**: 소문자 그대로 (예: `"active"`, `"pending"`, `"breakfast"`)
- **숫자**: 정수는 그대로, 실수는 소수점 두 자리까지 (예: `15.30`)
- **null 표현**: 값이 없으면 JSON `null` (필드 자체를 빼지 않음)

### 3.2 응답에서 항상 제외하는 필드

내부 관리용이므로 어떤 응답에도 노출하지 않는다.

- `deletedAt` — soft delete 타임스탬프
- `updatedAt` — 명시적으로 필요하다고 적힌 응답에서만 포함

### 3.3 에러 응답 포맷

NestJS 기본 예외 필터를 따른다. 우리 비즈니스 코드는 `code` 필드로 식별한다.

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "이미 활성 프로젝트가 존재합니다.",
  "code": "ACTIVE_PROJECT_ALREADY_EXISTS"
}
```

| 상태 코드 | 의미 | 사용 예 |
|----------|------|---------|
| 400 | 요청 형식 오류 | 필수 필드 누락, 타입 불일치 |
| 404 | 자원 없음 | 존재하지 않는 `:id`, 활성 프로젝트 없음 |
| 409 | 상태 충돌 | 활성 프로젝트 중복 생성, 상태 전이 위반 |
| 422 | 비즈니스 규칙 위반 | 프로젝트 기간 외 날짜, 빈 기록 저장, 종료된 프로젝트 편집 |

> 비즈니스 코드(`code`) 카탈로그는 각 도메인 문서의 "에러" 항목에 누적한다. 동일 코드를 여러 도메인에서 쓸 때만 본 README §3.4로 끌어올린다.

### 3.4 페이지네이션

목록 조회 응답은 다음 형태로 통일한다.

요청 쿼리:
- `limit` (number, 선택, 기본값 20, 최댓값 100)
- `offset` (number, 선택, 기본값 0)

응답 본문:
```json
{
  "total": 42,
  "items": [ /* 자원 객체 배열 */ ]
}
```

### 3.5 파일 업로드

- 컨텐츠 타입: `multipart/form-data`
- 단일 파일 필드명: `file`
- 응답: `201 Created` + `{ "imagePath": "data/images/xxx.jpg" }`
- 원본 이미지 덮어쓰기 금지 — 새 업로드는 새 파일명으로 저장 (스냅샷 경로 무결성 보호, ERD `99-design-notes.md §2` 참조)

### 3.6 파일 다운로드

- 컨텐츠 타입: `application/zip`
- 헤더: `Content-Disposition: attachment; filename="order-{id}.zip"`
- 본문: ZIP 바이너리 스트림

### 3.7 RESTful 원칙

본 명세서 전체에서 일관 적용한다.

1. 자원은 명사·복수형 (`/projects`, `/orders`, `/entries`)
2. HTTP 메서드 의미 준수: GET 조회 / POST 생성 / PUT 멱등 upsert / PATCH 부분 수정 / DELETE 삭제
3. 상태 전이는 `:id/{action}` 패턴 (`/orders/:id/cancel`, `/admin/orders/:id/start-processing`)
4. 활성 프로젝트 단축 경로 금지 — 항상 `/projects/:projectId/...`로 명시
5. 자원 식별자는 cuid 문자열 (ERD `README.md §4.1` 참조)

---

## 4. PRD ↔ ERD ↔ API 추적표

| 도메인 | PRD | ERD | API |
|--------|-----|-----|-----|
| 프로젝트 | [prd/01-project.md](../prd/01-project.md) | [erd/01-project.md](../erd/01-project.md) | [01-project.md](./01-project.md) |
| 일일 기록 | [prd/02-daily-entry.md](../prd/02-daily-entry.md) | [erd/02-daily-entry.md](../erd/02-daily-entry.md) · [erd/03-meal.md](../erd/03-meal.md) | [02-daily-entry.md](./02-daily-entry.md) |
| 대시보드 | [prd/03-dashboard.md](../prd/03-dashboard.md) | (조회만, 전용 엔티티 없음) | [03-dashboard.md](./03-dashboard.md) |
| 탐색 | [prd/04-browse.md](../prd/04-browse.md) | [erd/02-daily-entry.md](../erd/02-daily-entry.md) | [04-browse.md](./04-browse.md) |
| 주문 (사용자) | [prd/05-order.md](../prd/05-order.md) | [erd/04-order.md](../erd/04-order.md) | [05-order.md](./05-order.md) |
| 관리자 | [prd/06-admin.md](../prd/06-admin.md) | [erd/04-order.md](../erd/04-order.md) | [06-admin.md](./06-admin.md) |
| 익스포트 | [prd/07-export.md](../prd/07-export.md) · [spec/manifest-schema.md](../spec/manifest-schema.md) | [erd/04-order.md §3 (snapshot)](../erd/04-order.md) | [07-export.md](./07-export.md) |

> [`prd/99-post-mvp.md`](../prd/99-post-mvp.md)의 §2 컷 후보는 PRD 본문 FR에 `[Post-MVP로 이월]` 주석이 달린 항목만 본 명세에서 제외한다 (99 §4 원칙). §3 도메인 횡단 항목(인증·결제·감사 로그 등)은 처음부터 범위 외.

---

## 5. 변경 이력

| 버전 | 날짜 | 변경 내용 |
|------|------|---------|
| 1.0 | 2026-04-25 | 초안 — PRD 01~07, ERD 01~04 기반 작성 |
