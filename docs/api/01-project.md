# 01 — 프로젝트 API

## 개요

- **자원**: `Project`
- **한 줄 설명**: 다이어트 여정의 최상위 컨테이너. 활성 프로젝트는 동시에 1개만 존재한다.
- **관련 PRD**: [prd/01-project.md](../prd/01-project.md)
- **관련 ERD**: [erd/01-project.md](../erd/01-project.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | POST | `/projects` | 새 프로젝트 생성 | FR-L1-P01, FR-L1-P02, FR-L1-P07 |
| 2 | GET | `/projects` | 프로젝트 목록 (활성 + 종료) | FR-L1-P05 |
| 3 | GET | `/projects/active` | 활성 프로젝트 단건 조회 | — (UI/대시보드 연동) |
| 4 | GET | `/projects/:id` | 프로젝트 상세 | FR-L1-P05 |
| 5 | PATCH | `/projects/:id` | 프로젝트 편집 (이름·기간·표지 교체) | FR-L1-P08 |
| 6 | PATCH | `/projects/:id/close` | 수동 종료 (active → completed) | FR-L1-P04 |
| 7 | POST | `/projects/cover-image` | 표지 이미지 임시 업로드 (multipart) | FR-L1-P07 |

> 자동 종료(FR-L1-P03)는 별도 엔드포인트가 없다. `GET /projects/active`·`GET /projects/:id` 호출 시 `endDate < today`이면서 `status = 'active'`인 경우 서버가 lazy하게 `completed`로 전이한 결과를 반환한다.

---

## 상세

### 1. 프로젝트 생성

- **메서드 · 경로**: `POST /projects`
- **설명**: 새 다이어트 여정 컨테이너를 만든다. 이미 활성 프로젝트가 있으면 거부.

**요청 본문**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `name` | string | ✓ | 프로젝트 이름 (1~50자) |
| `startDate` | string (YYYY-MM-DD) | ✓ | 여정 시작일 |
| `endDate` | string (YYYY-MM-DD) | ✓ | 여정 종료일. `startDate` 이상이어야 함 |
| `coverImagePath` | string \| null | — | #7 임시 업로드 응답으로 받은 경로 문자열. 클라이언트가 임의로 만든 경로는 거부됨. 미사용 시 `null` 또는 생략 |

**성공 응답** — `201 Created`

```json
{
  "id": "clx1abc...",
  "name": "2026 봄 다이어트",
  "startDate": "2026-02-01",
  "endDate": "2026-04-30",
  "status": "active",
  "coverImagePath": null,
  "createdAt": "2026-04-25T01:00:00.000Z"
}
```

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 400 | `INVALID_DATE_RANGE` | `endDate < startDate` |
| 400 | `VALIDATION_FAILED` | `name` 길이 위반, 날짜 형식 오류 |
| 409 | `ACTIVE_PROJECT_ALREADY_EXISTS` | 이미 활성 프로젝트가 존재 (FR-L1-P02) |

**비즈니스 규칙**

- FR-L1-P02 활성 프로젝트 동시 1개 제약 — Service에서 사전 확인 + DB 부분 유니크 인덱스로 이중 방어 (ERD `README.md §4.5`).
- FR-L1-P07 — `coverImagePath`는 #7 업로드 응답으로 받은 값을 그대로 전달. 클라이언트가 임의 경로를 만들지 않는다.

---

### 2. 프로젝트 목록 조회

- **메서드 · 경로**: `GET /projects`
- **설명**: 활성/종료 프로젝트를 통합 조회. 정렬은 status에 따라 분기.
  - `status=completed` — `endDate desc` (최근 종료 먼저). 03-history 책장 그리드의 "최신순" 의미.
  - 그 외(전체·active) — `createdAt desc`.

**요청 쿼리**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `status` | enum (`active` \| `completed`) | — | 필터 (생략 시 전체) |
| `limit` | number | — | 기본값 20, 최댓값 100 |
| `offset` | number | — | 기본값 0 |

**성공 응답** — `200 OK`

```json
{
  "total": 3,
  "items": [
    {
      "id": "clx1abc...",
      "name": "2026 봄 다이어트",
      "startDate": "2026-02-01",
      "endDate": "2026-04-30",
      "status": "active",
      "coverImagePath": null,
      "createdAt": "2026-02-01T00:00:00.000Z"
    }
  ]
}
```

**비즈니스 규칙**

- `endDate < today`이고 `status = 'active'`인 항목은 응답 직전에 `completed`로 lazy 전이 (FR-L1-P03).
- ~~각 항목에 `latestOrderStatus`를 부여 (BE-Hist-1)~~ — **v0.2.4 롤백**. 진입점이 사이드바 *"주문 내역"*([screens/00-layout §3.1](../screens/00-layout.md#31-메뉴-구성-5개))으로 이동하면서 03-history 카드 주문 상태 칩이 폐기됐고, 응답 필드도 함께 제거됐다.
- 정렬은 status별로 박제됨(03-history.md §11 BE-Hist-2) — 클라이언트 정렬 의존 제거.

---

### 3. 활성 프로젝트 조회

- **메서드 · 경로**: `GET /projects/active`
- **설명**: 활성 프로젝트 단건을 반환. 없으면 `null`.

**성공 응답** — `200 OK`

목록 항목과 동일한 단일 객체. **활성 책이 없거나 lazy 전이로 자동 종료된 경우 응답 본문은 `null`** — "활성 없음 = 정상 상태"(첫 진입·종료 직후·새 책 시작 전)이므로 404 throw 하지 않는다 (콘솔 노이즈 제거 + 의미 정합).

**에러**

| 상태 | code | 조건 |
|------|------|------|
| — | — | 정상 분기에서는 에러 없음. 5xx 외 별도 에러 코드 없음 |

**비즈니스 규칙**

- 자동 종료 lazy 전이 적용 (FR-L1-P03). 호출 직전에 종료일이 지났다면 `completed`로 전이 후 `null` 반환.
- 프론트는 응답이 `null`이면 NoActive 분기(대시보드/05-entry 활성 없음 카드 등)로 진입.

---

### 4. 프로젝트 상세

- **메서드 · 경로**: `GET /projects/:id`
- **설명**: 특정 프로젝트의 메타 정보를 조회. 종료된 프로젝트 히스토리 페이지에서 사용.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `id` | string (cuid) | ✓ | 프로젝트 ID |

**성공 응답** — `200 OK`

목록 항목과 동일한 단일 객체.

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 존재하지 않거나 soft delete된 프로젝트 |

---

### 5. 프로젝트 편집

- **메서드 · 경로**: `PATCH /projects/:id`
- **설명**: 이름·기간·표지 이미지를 부분 갱신. 본문에 포함된 필드만 수정한다.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `id` | string (cuid) | ✓ | 프로젝트 ID |

**요청 본문** (모든 필드 선택 — 1개 이상 필수)

| 필드 | 타입 | 설명 |
|------|------|------|
| `name` | string | 새 이름 (1~50자) |
| `startDate` | string (YYYY-MM-DD) | 새 시작일 |
| `endDate` | string (YYYY-MM-DD) | 새 종료일. 본문에 포함된다면 `startDate` 이상이어야 함 |
| `coverImagePath` | string \| null | #7 임시 업로드 응답으로 받은 경로. `null`이면 표지 제거 |
| `confirmShrinkDeletes` | boolean | (기본 false) 기간 축소로 기록이 잘려나갈 때 함께 삭제할지 명시. true가 아니면 422로 거부 |

**성공 응답** — `200 OK`

수정된 후의 프로젝트 객체 (#1 응답과 동일 구조).

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 존재하지 않음 |
| 400 | `INVALID_DATE_RANGE` | `endDate < startDate` (둘 중 하나만 본문에 있어도 기존 값과 비교) |
| 422 | `RANGE_SHRINK_ORPHANS_RECORDS` | 새 기간 밖에 기록이 존재해 사용자 확인이 필요함 (FR-L1-P08). 응답 본문에 영향 정보 동봉 — `confirmShrinkDeletes:true`로 재호출 시 진행 |
| 400 | `EMPTY_PATCH_BODY` | 본문에 갱신할 필드가 하나도 없음 |
| 400 | `VALIDATION_FAILED` | 길이·형식 위반 |

**기록 함께 삭제 확인 응답 예시**

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "message": "삭제될 기간 안에 기록이 존재합니다.",
  "code": "RANGE_SHRINK_ORPHANS_RECORDS",
  "affectedEntryCount": 2,
  "affectedDates": ["2026-02-04", "2026-02-05"]
}
```

**비즈니스 규칙**

- FR-L1-P08 — 기간을 자유롭게 조정 가능. 새 범위 밖에 `DailyEntry`(soft delete 제외)가 있으면 1차 호출은 422로 거부하고 응답에 `affectedEntryCount`/`affectedDates`(asc 정렬) 동봉. 클라이언트가 사용자 확인을 받은 뒤 같은 본문 + `confirmShrinkDeletes: true`로 재호출하면 **잘려나가는 `DailyEntry`와 자식 `Meal`을 cascade soft delete**(동일 `deletedAt` 타임스탬프)하면서 기간을 갱신한다. 한 트랜잭션으로 묶어 원자성 보장 (ERD `01-project.md §4.3` 부모/자식 동일 deletedAt 정책 준수).
- 표지 교체 — 새 `coverImagePath`로 갱신. 기존 박제된 주문의 표지는 영향받지 않는다 (ADR-0005). `null` 전달 시 표지 제거.
- 활성·종료 상태 무관하게 편집 가능 (FR-L1-P06). 단, 종료 프로젝트의 `endDate`를 미래로 늘려도 자동으로 `active`로 되돌아가지 않는다 (ERD `01-project.md §6` 단방향 전이).

---

### 6. 프로젝트 수동 종료

- **메서드 · 경로**: `PATCH /projects/:id/close`
- **설명**: 활성 프로젝트를 즉시 종료(`active` → `completed`).
- **요청 본문**: 없음

**성공 응답** — `200 OK`

종료된 후의 프로젝트 객체.

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 존재하지 않음 |
| 409 | `PROJECT_ALREADY_CLOSED` | 이미 `completed` 상태 |

**비즈니스 규칙**

- FR-L1-P04 조기 종료. `endDate`는 변경하지 않고 상태만 전이.
- 종료 후에도 일일 기록은 그대로 보존되며, 주문은 별도 플로우(05-order)로 진행.

---

### 7. 표지 이미지 임시 업로드

- **메서드 · 경로**: `POST /projects/cover-image`
- **설명**: 프로젝트 표지 사진을 **자원 ID 없이** 먼저 업로드해 경로 문자열을 받는다. 응답의 `coverImagePath`를 #1 생성 또는 #5 편집 본문에 포함시켜야 실제 프로젝트에 연결된다.
- **컨텐츠 타입**: `multipart/form-data`
- **경로 파라미터**: 없음 (자원 ID 없는 임시 업로드)

**요청 본문 (form-data)**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `file` | binary | ✓ | 이미지 파일 (jpg/png/webp). 최대 10MB |

**성공 응답** — `201 Created`

```json
{
  "coverImagePath": "data/images/covers/1714000000-abc.jpg"
}
```

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 400 | `VALIDATION_FAILED` | `file` 누락 또는 빈 파일(buffer 없음/size 0) |
| 400 | `INVALID_FILE_TYPE` | 허용되지 않는 MIME 타입 |
| 413 | `FILE_TOO_LARGE` | 10MB 초과 |

**비즈니스 규칙**

- 본 엔드포인트는 **파일 저장만 수행**하며 어떤 `Project` 레코드도 변경하지 않는다. 클라이언트가 응답 `coverImagePath`를 받아 #1 생성 또는 #5 편집 본문 `coverImagePath` 필드로 포함시켜야 실제 연결이 일어난다.
- 새 업로드는 항상 새 파일명으로 저장 — **원본 덮어쓰기 금지** (ERD `01-project.md §5.3`, ADR-0005). 이미 박제된 주문 스냅샷이 기존 경로를 참조하므로 보호.
- 파일은 도커 볼륨 `data/images/covers/` 하위에 저장. 미연결 상태로 남은 파일(클라이언트가 업로드만 하고 #1·#5를 호출하지 않은 경우)은 **고아 파일**이 되며 정기 정리 정책은 Post-MVP.
- 끼니 이미지 업로드(02 #5)와 다르게 자원 ID를 경로에 두지 않는 이유: 표지는 "프로젝트 생성과 동시에" 입력되는 항목이라 ID가 없는 시점에도 호출 가능해야 한다.

---

## 응답 스키마 — Project

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `id` | string (cuid) | ✗ | 프로젝트 식별자 |
| `name` | string | ✗ | 프로젝트 이름 |
| `startDate` | string (YYYY-MM-DD) | ✗ | 시작일 |
| `endDate` | string (YYYY-MM-DD) | ✗ | 종료일 |
| `status` | enum | ✗ | `active` \| `completed` |
| `coverImagePath` | string | ✓ | 표지 이미지 경로. 미업로드 시 `null` |
| `createdAt` | string (ISO 8601) | ✗ | 생성 시각 (UTC) |

> `deletedAt`·`updatedAt`은 응답에서 제외 ([README.md §3.2](./README.md#32-응답에서-항상-제외하는-필드)).
>
> **v0.2.4 롤백 — `latestOrderStatus` 필드 제거.** 이전 v0.2.3에서 목록(#2) 응답에만 포함했던 가장 최근 주문 상태 필드는 사이드바 *"주문 내역"* 진입점 신설(00-layout §3.1) + 03-history 카드 주문 상태 칩 폐기에 따라 제거됐다. 03-history.md §11 BE-Hist-1 롤백 참조.
