# 02 — 일일 기록 API

## 개요

- **자원**: `DailyEntry`, `Meal`
- **한 줄 설명**: 프로젝트 기간 내 특정 날짜의 기록(체중·회고 + 끼니 4슬롯)을 upsert·조회·삭제하고 끼니 이미지를 업로드한다.
- **관련 PRD**: [prd/02-daily-entry.md](../prd/02-daily-entry.md)
- **관련 ERD**: [erd/02-daily-entry.md](../erd/02-daily-entry.md), [erd/03-meal.md](../erd/03-meal.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 활성 프로젝트의 단축 경로(`/entries/:date`)는 사용하지 않는다. 프론트는 `GET /projects/active`로 ID를 먼저 얻은 뒤 본 엔드포인트를 호출한다.

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | PUT | `/projects/:projectId/entries/:date` | 기록 upsert (멱등) | FR-L1-D01, D02, D04, D05, D06 |
| 2 | GET | `/projects/:projectId/entries` | 기록 목록 (페이지네이션) | FR-L1-D08 (조회) |
| 3 | GET | `/projects/:projectId/entries/:date` | 단일 기록 + meals 포함 | FR-L1-D08 (조회) |
| 4 | DELETE | `/projects/:projectId/entries/:date` | soft delete (Meal cascade) | FR-L1-D08 (삭제) |
| 5 | POST | `/projects/:projectId/entries/:date/meals/:slot/image` | 끼니 이미지 업로드 | FR-L1-D04 |

---

## 공통 경로 파라미터

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `projectId` | string (cuid) | ✓ | 대상 프로젝트 ID |
| `date` | string (YYYY-MM-DD) | ✓ | 기록 날짜. 프로젝트 `startDate` ~ `endDate` 범위 내 |
| `slot` | enum (`breakfast` \| `lunch` \| `dinner` \| `snack`) | ✓ (이미지 업로드 한정) | 끼니 슬롯 |

---

## 상세

### 1. 일일 기록 upsert

- **메서드 · 경로**: `PUT /projects/:projectId/entries/:date`
- **설명**: 해당 날짜의 기록을 생성하거나 갱신한다. 멱등 — 같은 본문으로 두 번 호출해도 결과 동일.

**요청 본문**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `weight` | number \| null | — | 당일 체중(kg). 소수 허용 |
| `reflection` | string \| null | — | 회고 (1~500자) |
| `meals` | array | — | 끼니 배열 (0~4개). 같은 `slot`이 두 번 나오면 400 |
| `meals[].slot` | enum | ✓ (배열 사용 시) | `breakfast` \| `lunch` \| `dinner` \| `snack` |
| `meals[].imagePath` | string \| null | — | 사전에 업로드 엔드포인트(#5)로 받은 경로. `null`이면 사진 없음 |
| `meals[].foodName` | string \| null | — | 음식명 (1~100자) |
| `meals[].carbs` | number \| null | — | 탄수화물 (g) |
| `meals[].protein` | number \| null | — | 단백질 (g) |
| `meals[].fat` | number \| null | — | 지방 (g) |
| `meals[].calories` | number \| null | — | 칼로리 (kcal) |

> 본문에 포함된 `meals` 배열은 **해당 날짜의 끼니 전체 상태**를 의미한다. 배열에서 빠진 슬롯은 soft delete 처리된다.

**성공 응답** — `200 OK`

```json
{
  "id": "clxe1...",
  "projectId": "clx1abc...",
  "date": "2026-04-20",
  "weight": 65.20,
  "reflection": "오늘은 회식이 있어서 야식까지 했다. 내일은 가볍게.",
  "meals": [
    {
      "id": "clxm1...",
      "slot": "breakfast",
      "imagePath": "data/images/abc.jpg",
      "foodName": "김치볶음밥",
      "carbs": 60.0,
      "protein": 20.0,
      "fat": 12.5,
      "calories": 480.0
    }
  ],
  "createdAt": "2026-04-20T13:00:00.000Z",
  "updatedAt": "2026-04-20T13:00:00.000Z"
}
```

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 422 | `DATE_OUT_OF_PROJECT_RANGE` | `date`가 프로젝트 기간 밖 (FR-L1-D07 위반) |
| 422 | `EMPTY_ENTRY` | `weight`·`reflection`·`meals` 모두 비어있음 (FR-L1-D06) |
| 400 | `DUPLICATE_MEAL_SLOT` | 동일 `slot`이 `meals`에 두 번 포함 |
| 400 | `VALIDATION_FAILED` | 길이·타입·음수 검증 실패 |

**비즈니스 규칙**

- FR-L1-D02 날짜 유일성 — `(projectId, date)` 부분 유니크 인덱스로 보장.
- FR-L1-D06 빈 기록 거부 — `weight === null && reflection === null && meals` 모두 빈값(이미지·음식명·매크로 4종 전부 null)이면 거부.
- 끼니 cascade — `meals` 배열에 포함되지 않은 기존 슬롯은 soft delete (`deletedAt = now()`).
- 종료된 프로젝트(`status = 'completed'`)에서도 호출 가능 (FR-L1-P06). 단, 이미 생성된 주문 스냅샷에는 영향 없음 (ADR-0005).

---

### 2. 기록 목록 조회

- **메서드 · 경로**: `GET /projects/:projectId/entries`
- **설명**: 프로젝트의 일일 기록을 최신순으로 페이지네이션 조회. 리스트 뷰에서 사용.

**요청 쿼리**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `limit` | number | — | 기본 20, 최대 100 |
| `offset` | number | — | 기본 0 |

**성공 응답** — `200 OK`

```json
{
  "total": 42,
  "items": [
    {
      "id": "clxe1...",
      "date": "2026-04-20",
      "weight": 65.20,
      "reflection": "오늘은 회식...",
      "mealCount": 3,
      "firstMeal": {
        "slot": "breakfast",
        "imagePath": "meals/clxe1-breakfast.jpg",
        "foodName": "토스트와 계란"
      }
    }
  ]
}
```

> 목록에서는 `meals` 본문을 펼치지 않고 `mealCount`만 노출 (목록 페이로드 절감). 상세는 #3 호출.

**`firstMeal`** (BE-H3 = BE-P1) — 카드 표지용. slot 우선순위(아침→점심→저녁→간식)로 가장 빠른 끼니 1건만 노출. 끼니 0건이면 `null`. `imagePath`·`foodName`은 각각 nullable. 01-home 최근 기록 슬라이더·02-project 카드 표지에 활용 — N+1 호출 회피.

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |

---

### 3. 단일 기록 조회

- **메서드 · 경로**: `GET /projects/:projectId/entries/:date`
- **설명**: 특정 날짜 기록과 끼니 4슬롯을 함께 반환. 해당 날짜 기록이 없으면 `null`.

**성공 응답** — `200 OK`

#1 upsert와 동일한 구조 (`meals` 포함). **해당 날짜에 기록이 없으면 응답 본문은 `null`** — "그날 안 적은 게 정상 상태"이므로 404 throw 하지 않는다(콘솔 노이즈 제거 + 의미 정합). 프론트는 `null`을 받으면 EmptyDate 분기(02-project 우측 패널 빈 상태) 또는 NewEntry 분기(05-entry 빈 폼)로 진입.

> mutation(#1 PUT, #4 DELETE)는 `ENTRY_NOT_FOUND`를 그대로 사용한다 — GET 분기만 변경.

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 (URL 오입력 시나리오 — 그대로 유지) |

---

### 4. 일일 기록 삭제

- **메서드 · 경로**: `DELETE /projects/:projectId/entries/:date`
- **설명**: 해당 날짜 기록과 그 자식 끼니 전부를 soft delete.
- **요청 본문**: 없음

**성공 응답** — `204 No Content`

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 404 | `ENTRY_NOT_FOUND` | 해당 날짜 기록 없음 |

**비즈니스 규칙**

- DailyEntry → Meal에 동일 `deletedAt` 타임스탬프 전파 (ERD `99-design-notes §2`).
- 이미 박제된 주문 스냅샷에는 영향 없음. 이미지 파일도 디스크에서 지우지 않는다.

---

### 5. 끼니 이미지 업로드

- **메서드 · 경로**: `POST /projects/:projectId/entries/:date/meals/:slot/image`
- **설명**: 끼니 슬롯에 사진 1장을 업로드한다. 응답으로 받은 `imagePath`를 #1 upsert 본문에 포함시켜 끼니와 연결한다.
- **컨텐츠 타입**: `multipart/form-data`

**요청 본문 (form-data)**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `file` | binary | ✓ | 이미지 파일 (jpg/png/webp). 최대 10MB |

**성공 응답** — `201 Created`

```json
{
  "imagePath": "data/images/2026-04-20-abc123.jpg"
}
```

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 422 | `DATE_OUT_OF_PROJECT_RANGE` | `date`가 프로젝트 기간 밖 |
| 400 | `INVALID_SLOT` | `slot`이 enum 외 값 |
| 400 | `INVALID_FILE_TYPE` | 허용되지 않는 MIME 타입 |
| 413 | `FILE_TOO_LARGE` | 10MB 초과 |
| 400 | `VALIDATION_FAILED` | `file` 필드 누락 또는 `date`가 `YYYY-MM-DD` 형식 위반 |

**비즈니스 규칙**

- 새 업로드는 항상 새 파일명으로 저장 — **원본 덮어쓰기 금지** (ERD `03-meal.md §4.2`, ADR-0005). 주문 스냅샷이 경로로 참조하므로 보호.
- 업로드 자체는 Meal 레코드를 만들지 않는다. `imagePath` 문자열만 반환하고, 실제 연결은 #1 upsert 본문의 `meals[].imagePath`로 일어난다.
- 파일은 도커 볼륨 `data/images/` 하위에 저장.

---

## 응답 스키마

### DailyEntry

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `id` | string (cuid) | ✗ | 식별자 |
| `projectId` | string (cuid) | ✗ | 소속 프로젝트 |
| `date` | string (YYYY-MM-DD) | ✗ | 기록 날짜 |
| `weight` | number | ✓ | 체중 (kg) |
| `reflection` | string | ✓ | 회고 |
| `meals` | array of Meal | ✗ | 끼니 배열 (0~4개). 목록 응답에서는 `mealCount` (number)로 대체 |
| `createdAt` | string (ISO 8601) | ✗ | 생성 시각 |
| `updatedAt` | string (ISO 8601) | ✗ | 수정 시각. **본 자원에 한해 응답 포함** — 클라이언트의 캐시 무효화·"최근 수정" 표시 용도 (README §3.2 예외) |

### Meal

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `id` | string (cuid) | ✗ | 식별자 |
| `slot` | enum | ✗ | `breakfast` \| `lunch` \| `dinner` \| `snack` |
| `imagePath` | string | ✓ | 서버 파일 경로 |
| `foodName` | string | ✓ | 음식명 |
| `carbs` | number | ✓ | 탄수화물 (g) |
| `protein` | number | ✓ | 단백질 (g) |
| `fat` | number | ✓ | 지방 (g) |
| `calories` | number | ✓ | 칼로리 (kcal) |

> `dailyEntryId`·`deletedAt`은 응답에서 제외.
