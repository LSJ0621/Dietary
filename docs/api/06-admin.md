# 06 — 관리자 API

## 개요

- **자원**: `Order` (관리자 시점)
- **한 줄 설명**: `/admin` 경로의 주문 처리 화면이 사용한다. 주문 목록 조회, 상세 조회(snapshot 포함), 상태 전이 두 가지(`processing` 진입·완료)를 제공.
- **관련 PRD**: [prd/06-admin.md](../prd/06-admin.md)
- **관련 ERD**: [erd/04-order.md](../erd/04-order.md) (특히 §5.2 상태 전이 매트릭스)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 인증은 없다 (FR-L2-A01) — 과제 범위상 단일 유저·로그인 없음 정책이 `/admin`에도 그대로 적용된다.
> ZIP 다운로드는 [07-export.md](./07-export.md)에서 분리 정의. "ZIP 내보내기 & 처리 시작" 원클릭 UX는 클라이언트가 본 문서 #3 호출 직후 07의 export 엔드포인트를 호출해 구현한다.

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | GET | `/admin/orders` | 관리자 주문 목록 (필터·정렬·페이지네이션) | FR-L2-A02, A06 |
| 2 | GET | `/admin/orders/:id` | 관리자 주문 상세 (snapshot 전체 포함) | FR-L2-A03 |
| 3 | PATCH | `/admin/orders/:id/start-processing` | `pending` → `processing` | FR-L2-A04, FR-L3-E06 |
| 4 | PATCH | `/admin/orders/:id/complete` | `processing` → `completed` | FR-L2-A05 |

---

## 상세

### 1. 관리자 주문 목록

- **메서드 · 경로**: `GET /admin/orders`
- **설명**: 주문 관리 테이블에 표시할 목록. 사용자 시점 목록(05 #2)과 달리 모든 프로젝트의 주문을 한 화면에서 본다.

**요청 쿼리**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `status` | enum | — | `pending` \| `processing` \| `completed` \| `cancelled`. 생략 시 전체 |
| `sort` | enum | — | `createdAt:asc` \| `createdAt:desc` (기본 `createdAt:desc`) |
| `limit` | number | — | 기본 20, 최대 100 |
| `offset` | number | — | 기본 0 |

**성공 응답** — `200 OK`

```json
{
  "total": 12,
  "items": [
    {
      "id": "clxo1...",
      "projectId": "clx1abc...",
      "projectName": "2026 봄 다이어트",
      "rangeStart": "2026-02-01",
      "rangeEnd": "2026-04-30",
      "status": "pending",
      "createdAt": "2026-04-25T01:00:00.000Z"
    }
  ],
  "counts": {
    "pending": 3,
    "processing": 2,
    "completed": 6,
    "cancelled": 1
  }
}
```

**비즈니스 규칙**

- 정렬 키는 `createdAt` 한 가지로 한정 (단일 유저 시연 환경에서 충분).
- `projectName`은 응답에 평면화해 노출 — 관리자 화면에서 한 줄에 한 주문이 보여야 함 (FR-L2-A02).
- `counts`는 status 필터 무관하게 baseWhere(deletedAt만 적용)에서 산출 — 칩 라벨에 4종이 항상 표시. `?status=X`를 함께 보내도 `counts`는 풀 전체에서 산출된다(필터된 결과는 `total`·`items`에만 반영). 4종 키는 항상 채워지며 누락 시 0. 사용자 시점(05 #2)과 동일 모양.

---

### 2. 관리자 주문 상세

- **메서드 · 경로**: `GET /admin/orders/:id`
- **설명**: 사용자 시점 상세(05 #3)와 달리 `snapshot` 전체와 일일 페이지(`dailyPages`)까지 노출. 관리자가 ZIP 내보내기 전 책 내용을 검토하기 위함.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `id` | string (cuid) | ✓ | 주문 ID |

**성공 응답** — `200 OK`

```json
{
  "id": "clxo1...",
  "projectId": "clx1abc...",
  "rangeStart": "2026-02-01",
  "rangeEnd": "2026-04-30",
  "status": "pending",
  "processingAt": null,
  "completedAt": null,
  "cancelledAt": null,
  "createdAt": "2026-04-25T01:00:00.000Z",
  "snapshot": {
    "orderMetadata": { /* ERD 04 §3 트리 그대로 */ },
    "cover": { /* ... */ },
    "dailyPages": [ /* ... */ ],
    "summary": { /* ... */ }
  }
}
```

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| (Order 본체 필드) | — | — | 05 응답 스키마와 동일 (`cover`·`summary`는 `snapshot` 안에서 펼쳐 표현) |
| `snapshot` | object | ✗ | ERD `04-order.md §3` 트리 전체. 서버 원본 경로(`*SourcePath`) 형태 |

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |

**비즈니스 규칙**

- `snapshot`은 박제된 그대로 응답에 포함 — 어떤 변환도 거치지 않는다 (ADR-0005 불변성).
- 이미지 경로는 `photoSourcePath`(서버 원본)로 노출. ZIP 응답에서 사용하는 `photoPath`(상대 경로)와는 다름 (ERD `04-order.md §3.2`).

---

### 3. 처리 시작

- **메서드 · 경로**: `PATCH /admin/orders/:id/start-processing`
- **설명**: 주문을 `pending`에서 `processing`으로 전이.
- **요청 본문**: 없음

**성공 응답** — `200 OK`

#2와 동일 구조 (`status = "processing"`, `processingAt`이 현재 시각으로 채워짐).

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |
| 409 | `INVALID_STATUS_TRANSITION` | 현재 상태가 `pending`이 아님 (ERD §5.2 매트릭스 위반) |

**비즈니스 규칙**

- 상태 전이 매트릭스는 ERD `04-order.md §5.2` 단일 관리.
- `processingAt` 컬럼이 NULL일 때만 `now()`로 채움 (덮어쓰지 않음).
- "ZIP 내보내기 & 처리 시작"(FR-L2-A04) 원클릭 UX의 백엔드 절반이며, 동시에 **FR-L3-E06 "익스포트 트리거 시 처리 중 자동 전이"의 구현 지점**이다. PRD 07이 말하는 "자동 전이"는 백엔드 한 호출이 아니라 **클라이언트가 본 호출 → 07-export #1을 순차로 보내는 시퀀스**로 만족한다. 클라이언트는 본 호출이 200을 받으면 곧바로 [07-export.md #1](./07-export.md)을 호출해 ZIP을 받는다. 두 호출이 모두 멱등하므로 중간 실패 시 재시도 가능 (이미 `processing`이면 본 호출은 409, 다운로드는 성공).

---

### 4. 완료 처리

- **메서드 · 경로**: `PATCH /admin/orders/:id/complete`
- **설명**: 주문을 `processing`에서 `completed`로 전이. 인쇄·발송 완료 후 호출.
- **요청 본문**: 없음

**성공 응답** — `200 OK`

#2와 동일 구조 (`status = "completed"`, `completedAt`이 현재 시각으로 채워짐).

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |
| 409 | `INVALID_STATUS_TRANSITION` | 현재 상태가 `processing`이 아님 |

**비즈니스 규칙**

- 종결 상태(`completed`·`cancelled`)에서는 어떤 전이도 허용되지 않는다 (ERD §5.2).
- `completedAt` 컬럼이 NULL일 때만 `now()`로 채움.
