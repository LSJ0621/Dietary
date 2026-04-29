# 05 — 주문 API (사용자 시점)

## 개요

- **자원**: `Order`
- **한 줄 설명**: 프로젝트 단위 책 주문을 생성·조회·미리보기·취소한다. 주문 생성 시 콘텐츠가 `snapshot`에 박제되어 이후 원본 수정과 무관해진다.
- **관련 PRD**: [prd/05-order.md](../prd/05-order.md)
- **관련 ERD**: [erd/04-order.md](../erd/04-order.md)
- **관련 ADR**: [adr/0005-order-snapshot-policy.md](../adr/0005-order-snapshot-policy.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 관리자 시점(상태 전이·snapshot 전체 노출)은 [06-admin.md](./06-admin.md), ZIP 다운로드는 [07-export.md](./07-export.md).

### snapshot 노출 정책 (3단계)

| 응답 | 노출 범위 | 용도 |
|------|----------|------|
| #1 주문 생성 / #3 주문 상세 (본 문서) | `cover` + `summary`만 | 사용자 시점에서 책의 표지·요약 통계만 빠르게 표시. 페이로드 절감 |
| #4 미리보기 (본 문서) | `cover` + `dailyPages` + `summary` | 주문 확정 전 책 내용 전체 검토용. 실시간 계산, 박제 X |
| 06 #2 관리자 상세 | `snapshot` 전체 (orderMetadata 포함) | 파트너가 ZIP 내보내기 전 박제된 콘텐츠 리뷰 |

이미지 경로 키는 모두 서버 원본 형태(`*SourcePath`)로 노출된다. ZIP 상대 경로(`*Path`)로의 변환은 [07-export.md](./07-export.md)에서만 일어난다.

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | POST | `/orders` | 주문 생성 (snapshot 박제) | FR-L2-O01, O03, O04, O06 |
| 2 | GET | `/orders` | 주문 목록 (사용자 시점) | PRD 05 §5 — `/orders` 목록 화면 |
| 3 | GET | `/orders/:id` | 주문 상세 — 메타 + 표지 + 요약 통계 | FR-L2-S04 |
| 4 | GET | `/orders/preview` | 주문 확정 전 미리보기 (실시간 계산, 박제 X) | FR-L2-O05 |
| 5 | PATCH | `/orders/:id/cancel` | 주문 취소 (`pending`만 허용) | FR-L2-S02, S03 |

---

## 상세

### 1. 주문 생성

- **메서드 · 경로**: `POST /orders`
- **설명**: 지정한 프로젝트·구간으로 주문을 만든다. **호출 시점**의 일일 기록을 `snapshot`으로 박제. 상태는 `pending`.

**요청 본문**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `projectId` | string (cuid) | ✓ | 대상 프로젝트 ID |
| `rangeStart` | string (YYYY-MM-DD) | ✓ | 구간 시작일. 프로젝트 `startDate` 이상 |
| `rangeEnd` | string (YYYY-MM-DD) | ✓ | 구간 종료일. 프로젝트 `endDate` 이하, `rangeStart` 이상 |
| `quantity` | integer (≥1) | — | 주문 권수. 생략 시 1. 자유 입력(상한 없음). **본체 컬럼** — snapshot에는 박제하지 않음(ADR-0005·ADR-0007) |

**성공 응답** — `201 Created`

```json
{
  "id": "clxo1...",
  "projectId": "clx1abc...",
  "rangeStart": "2026-02-01",
  "rangeEnd": "2026-04-30",
  "quantity": 1,
  "status": "pending",
  "processingAt": null,
  "completedAt": null,
  "cancelledAt": null,
  "createdAt": "2026-04-25T01:00:00.000Z",
  "cover": {
    "title": "2026 봄 다이어트",
    "period": "2026.02.01 ~ 2026.04.30",
    "coverSourcePath": null,
    "startWeight": 70.00,
    "endWeight": 65.20
  },
  "summary": {
    "totalRecordedDays": 42,
    "averageCalories": 1850.30,
    "averageMacros": { "carbs": 220.5, "protein": 110.2, "fat": 65.0 },
    "weightChange": -4.80
  }
}
```

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `summary.totalRecordedDays` | number | ✗ | 박제된 일일 기록 수 |
| `summary.averageCalories` | number | ✓ | 끼니 0건이면 `null` (산출 불가). 1건 이상이면 평균 |
| `summary.averageMacros` | object | ✓ | 끼니 0건이면 객체 전체 `null`. 객체 내부 `carbs`/`protein`/`fat`은 평균 number |
| `summary.weightChange` | number | ✓ | 체중 기록 0건이면 `null` (산출 불가). 1건 이상이면 `endWeight - startWeight` |

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 422 | `RANGE_OUT_OF_PROJECT` | `rangeStart`·`rangeEnd`가 프로젝트 기간 밖 (FR-L2-O03) |
| 422 | `INVALID_RANGE` | `rangeEnd < rangeStart` |
| 422 | `EMPTY_ORDER_RANGE` | 구간 내 일일 기록이 0건 (실질적 책 품질) |
| 409 | `UNFINISHED_ORDER_EXISTS` | 같은 프로젝트에 이미 `pending`/`processing` 주문 존재 (FR-L2-O04) |

> `cover.coverSourcePath`는 ERD `04-order.md §3` snapshot 트리와 동일한 키. 서버 원본 경로 형태이며, 프로젝트가 표지 미업로드인 경우 `null`. ZIP 상대 경로(`coverImagePath`)로의 변환은 07-export에서만 발생.

**비즈니스 규칙**

- FR-L2-O06 스냅샷 박제 — 호출 시점에 `Project`·`DailyEntry`·`Meal` 데이터를 읽어 `snapshot` JSON 구성. 이후 원본 변경은 박제에 영향 없음.
- FR-L2-O04 처리 미완 유일성 — 부분 유니크 인덱스로 보장 (ERD `04-order.md §5.1`).
- 응답에는 `snapshot` 전체를 펼치지 않는다. `cover`·`summary`만 클라이언트 표시용으로 노출.
- **summary 산출 불가 시 `null`** — 거짓 0 fallback 차단(시연 시 "0kcal/일", "0kg 변화" 노출 방지). 박제 시점에 결정되며 ADR-0005 에 따라 이후 수정 X.
  - `weightChange`: 체중 기록 0건이면 `null`
  - `averageCalories`·`averageMacros`: 끼니 0건이면 `null` (객체 자체)

---

### 2. 주문 목록 조회

- **메서드 · 경로**: `GET /orders`
- **설명**: 사용자 시점 주문 리스트. 최신순 정렬.

**요청 쿼리**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `projectId` | string | — | 특정 프로젝트로 필터 |
| `status` | enum (`pending` \| `processing` \| `completed` \| `cancelled`) | — | 상태 필터 |
| `limit` | number | — | 기본 20, 최대 100 |
| `offset` | number | — | 기본 0 |

**성공 응답** — `200 OK`

```json
{
  "total": 5,
  "items": [
    {
      "id": "clxo1...",
      "projectId": "clx1abc...",
      "projectName": "2026 봄 다이어트",
      "coverThumbnailPath": "data/images/cover-spring.jpg",
      "rangeStart": "2026-02-01",
      "rangeEnd": "2026-04-30",
      "quantity": 1,
      "status": "pending",
      "createdAt": "2026-04-25T01:00:00.000Z"
    }
  ],
  "counts": {
    "pending": 2,
    "processing": 1,
    "completed": 2,
    "cancelled": 0
  }
}
```

> 목록에서는 `cover`·`summary`·상태 타임스탬프를 제외해 페이로드 절감. 표지 노출은 `coverThumbnailPath`(snapshot.cover.coverSourcePath 단일 출처)로 평면화 — 카드별 N+1 회피.
>
> `counts`는 status 필터 무관하게 baseWhere(projectId 필터만 적용)에서 산출 — 칩 라벨에 4종이 항상 표시. `?status=X`를 함께 보내도 `counts`는 풀 전체에서 산출된다(필터된 결과는 `total`·`items`에만 반영). 4종 키는 항상 채워지며 누락 시 0.

---

### 3. 주문 상세

- **메서드 · 경로**: `GET /orders/:id`
- **설명**: 주문 상태와 표지·요약 통계를 함께 반환. 일일 페이지 전체(`dailyPages`)는 포함하지 않는다 — 사용자 시점에서는 책의 미리보기 단위가 아니다.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `id` | string (cuid) | ✓ | 주문 ID |

**성공 응답** — `200 OK`

#1 응답과 동일한 구조 (`status`·`processingAt`·`completedAt`·`cancelledAt`을 현재 값으로 반영).

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |

---

### 4. 주문 미리보기

- **메서드 · 경로**: `GET /orders/preview`
- **설명**: 주문 확정 전, 지정한 프로젝트·구간으로 책이 어떻게 만들어질지 **실시간으로** 계산해 반환. 어떤 데이터도 박제하지 않는다.

**요청 쿼리**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `projectId` | string | ✓ | 대상 프로젝트 |
| `rangeStart` | string (YYYY-MM-DD) | ✓ | 구간 시작일 |
| `rangeEnd` | string (YYYY-MM-DD) | ✓ | 구간 종료일 |

**성공 응답** — `200 OK`

```json
{
  "projectId": "clx1abc...",
  "projectName": "2026 봄 다이어트",
  "rangeStart": "2026-02-01",
  "rangeEnd": "2026-04-30",
  "cover": {
    "title": "2026 봄 다이어트",
    "period": "2026.02.01 ~ 2026.04.30",
    "coverSourcePath": null,
    "startWeight": 70.00,
    "endWeight": 65.20
  },
  "dailyPages": [
    {
      "date": "2026-02-01",
      "weight": 70.00,
      "reflection": "...",
      "meals": {
        "breakfast": {
          "photoSourcePath": "data/images/abc.jpg",
          "description": "김치볶음밥",
          "carbs": 60.0, "protein": 20.0, "fat": 12.5, "calories": 480.0
        },
        "lunch": null,
        "dinner": null,
        "snack": null
      }
    }
  ],
  "summary": {
    "totalRecordedDays": 42,
    "averageCalories": 1850.30,
    "averageMacros": { "carbs": 220.5, "protein": 110.2, "fat": 65.0 },
    "weightChange": -4.80,
    "weightSeries": [
      { "date": "2026-02-01", "weight": 70.00 }
    ]
  }
}
```

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 422 | `RANGE_OUT_OF_PROJECT` | 구간이 프로젝트 기간 밖 |
| 422 | `INVALID_RANGE` | `rangeEnd < rangeStart` |

**비즈니스 규칙**

- FR-L2-O05 — 미리보기는 박제하지 않는다. 사용자가 미리보기를 보던 중 원본이 바뀌었다면 #1 호출 시점의 바뀐 내용이 박제된다 (PRD §3.1.1).
- 구조는 ERD `04-order.md §3`의 snapshot 트리와 동일하지만, 어디까지나 "예상 결과"이며 DB에 저장되지 않는다.
- `meals`는 4슬롯 고정 키 객체형 (비어있는 슬롯은 `null`).

---

### 5. 주문 취소

- **메서드 · 경로**: `PATCH /orders/:id/cancel`
- **설명**: 접수 상태 주문을 취소한다. `pending` 외 상태에서는 거부.
- **요청 본문**: 없음

**성공 응답** — `200 OK`

#1 응답과 동일 구조. `status = "cancelled"`, `cancelledAt`이 현재 시각으로 채워짐.

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |
| 409 | `INVALID_STATUS_TRANSITION` | 현재 상태가 `pending`이 아님 (FR-L2-S03) |

**비즈니스 규칙**

- FR-L2-S02 취소는 `pending`에서만 허용.
- 상태 전이 매트릭스는 ERD `04-order.md §5.2` 단일 관리. 본 명세는 그 매트릭스의 한 셀(`pending → cancelled`)만 노출.
- `cancelledAt` 컬럼이 NULL일 때만 `now()`로 채움 (덮어쓰지 않음).

---

## 응답 스키마

### Order (사용자 시점)

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `id` | string (cuid) | ✗ | 식별자 |
| `projectId` | string (cuid) | ✗ | 소속 프로젝트 |
| `rangeStart` | string (YYYY-MM-DD) | ✗ | 구간 시작일 |
| `rangeEnd` | string (YYYY-MM-DD) | ✗ | 구간 종료일 |
| `quantity` | integer | ✗ | 주문 권수 (≥1, 본체 컬럼) |
| `status` | enum | ✗ | `pending` \| `processing` \| `completed` \| `cancelled` |
| `processingAt` | string (ISO 8601) | ✓ | `processing` 도달 시각 |
| `completedAt` | string (ISO 8601) | ✓ | `completed` 도달 시각 |
| `cancelledAt` | string (ISO 8601) | ✓ | `cancelled` 도달 시각 |
| `createdAt` | string (ISO 8601) | ✗ | 생성 시각 |
| `cover` | object | ✗ | snapshot에서 추출한 표지 정보 |
| `summary` | object | ✗ | snapshot에서 추출한 요약 통계 |

> 사용자 시점 응답에는 `snapshot.dailyPages` 전체를 노출하지 않는다. 일일 페이지 노출은 #4 미리보기 또는 [06-admin.md](./06-admin.md) 관리자 상세 한정.
