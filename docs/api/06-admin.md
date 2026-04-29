# 06 — 관리자 API

## 개요

- **자원**: `Order` (관리자 시점)
- **한 줄 설명**: `/admin` 경로의 주문 처리 화면이 사용한다. 주문 목록 조회, 상세 조회(snapshot 포함), 상태 전이 두 가지(`processing` 진입·완료)를 제공.
- **관련 PRD**: [prd/06-admin.md](../prd/06-admin.md)
- **관련 ERD**: [erd/04-order.md](../erd/04-order.md) (특히 §5.2 상태 전이 매트릭스)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 인증은 없다 (FR-L2-A01) — 과제 범위상 단일 유저·로그인 없음 정책이 `/admin`에도 그대로 적용된다.
> ZIP 다운로드는 [07-export.md](./07-export.md)에서 분리 정의. "ZIP 내보내기 & 처리 시작" 원클릭 UX는 클라이언트가 **07의 export 엔드포인트(ZIP Blob) 호출이 성공한 직후 본 문서 #3을 호출**해 구현한다 — ZIP이 사용자 손에 들어왔을 때만 상태를 처리 중으로 전이시켜, 다운로드 실패 시 `pending` 그대로 두어 재시도 가능하게 한다(코드 SoT).

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | GET | `/admin/orders` | 관리자 주문 목록 (필터·정렬·페이지네이션) | FR-L2-A02, A06 |
| 2 | GET | `/admin/orders/:id` | 관리자 주문 상세 (snapshot 전체 포함) | FR-L2-A03 |
| 3 | PATCH | `/admin/orders/:id/start-processing` | `pending` → `processing` | FR-L2-A04, FR-L3-E06 |
| 4 | PATCH | `/admin/orders/:id/complete` | `processing` → `completed` | FR-L2-A05 |
| 5 | PATCH | `/admin/orders/batch/start-processing` | 일괄 `pending` → `processing` (부분 성공 허용) | FR-L2-A04 보강 |
| 6 | GET | `/admin/dashboard` | 운영자 대시보드 KPI · Top3 · 최근 7일 추이 | FR-L2-A02 보강 |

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
      "quantity": 1,
      "status": "pending",
      "createdAt": "2026-04-25T01:00:00.000Z",
      "lastExportFailureCode": null,
      "lastExportFailureAt": null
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

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `lastExportFailureCode` | string \| null | ✓ | 가장 최근 일괄 ZIP 추출(`POST /admin/orders/batch/export`)에서 실패한 경우의 ErrorCode. 성공 시점 또는 한 번도 시도 안 된 경우 `null`. 0.4 신규 |
| `lastExportFailureAt` | string \| null | ✓ | 위 실패가 발생한 ISO 시각. 0.4 신규 |

**비즈니스 규칙**

- 정렬 키는 `createdAt` 한 가지로 한정 (단일 유저 시연 환경에서 충분).
- `projectName`은 응답에 평면화해 노출 — 관리자 화면에서 한 줄에 한 주문이 보여야 함 (FR-L2-A02).
- `counts`는 status 필터 무관하게 baseWhere(deletedAt만 적용)에서 산출 — 칩 라벨에 4종이 항상 표시. `?status=X`를 함께 보내도 `counts`는 풀 전체에서 산출된다(필터된 결과는 `total`·`items`에만 반영). 4종 키는 항상 채워지며 누락 시 0. 사용자 시점(05 #2)과 동일 모양.
- `lastExportFailure*` 두 필드는 일괄 ZIP 부분 성공 정책(07 §2)의 영구 추적용. 다음 일괄 시도에서 성공 시 NULL로 리셋, 실패 시 새 값으로 덮어씀.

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
  "quantity": 1,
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
- "ZIP 내보내기 & 처리 시작"(FR-L2-A04) 원클릭 UX의 백엔드 절반이며, 동시에 **FR-L3-E06 "익스포트 트리거 시 처리 중 자동 전이"의 구현 지점**이다. PRD 07이 말하는 "자동 전이"는 백엔드 한 호출이 아니라 **클라이언트가 07-export #1 → 본 호출을 순차로 보내는 시퀀스**로 만족한다. 클라이언트는 [07-export.md #1](./07-export.md)을 먼저 호출해 ZIP Blob을 다운로드한 뒤(브라우저로 파일 저장 트리거), 그게 성공한 경우에만 본 호출로 상태를 전이시킨다(코드 SoT — `frontend/src/app/admin/orders/[id]/_components/admin-order-shell.tsx`). 두 호출이 모두 멱등하므로 중간 실패 시 재시도 가능 — ZIP은 받았는데 본 호출이 409면 이미 다른 탭에서 전이된 상태로 간주하고 토스트만 안내, ZIP 실패면 `pending` 유지로 사용자가 다시 클릭하면 됨.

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

---

### 5. 일괄 처리 시작

- **메서드 · 경로**: `PATCH /admin/orders/batch/start-processing`
- **설명**: 여러 주문을 한 번에 `pending → processing`으로 전이. 일괄 ZIP 추출(07-export #2) 직후 호출되는 시퀀스 후반부.
- **트랜잭션 정책**: ❗ **부분 성공 허용** — `$transaction`으로 묶지 않고 각 id 독립 처리. 한 건이 실패해도 다른 건은 그대로 전이.

**요청 본문**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `ids` | string[] | ✓ | 주문 ID 배열. 1 ≤ 길이 ≤ 50 |

**성공 응답** — `200 OK`

```json
{
  "success": [
    { "id": "clxo1...", "projectId": "...", "status": "processing", "processingAt": "...", "completedAt": null, "cancelledAt": null, "createdAt": "...", "snapshot": { /* ... */ } }
  ],
  "failed": [
    { "id": "clxo2...", "errorCode": "INVALID_STATUS_TRANSITION", "message": "접수 상태의 주문만 처리 시작할 수 있습니다." }
  ]
}
```

| 필드 | 타입 | 비고 |
|------|------|------|
| `success` | `AdminOrderResponseDto[]` | 단건 #3 성공 응답 모양과 동일 (snapshot 전체 포함) |
| `failed[].id` | string | 실패한 주문 ID |
| `failed[].errorCode` | string | `ErrorCode` enum 문자열. 단건 호출이었다면 throw됐을 코드와 동일 |
| `failed[].message` | string | 한국어 사용자 메시지 (모달에 그대로 표시 가능) |

**에러**

요청 자체 검증 실패만 비-200으로 반환. 개별 항목 실패는 200 응답의 `failed` 배열로 표현.

| 상태 | code | 조건 |
|------|------|------|
| 400 | `VALIDATION_FAILED` | `ids` 배열 비어있음 / 길이 50 초과 / 문자열 아님 |

개별 항목 실패는 단건 #3과 같은 사유 — `ORDER_NOT_FOUND`(삭제·없음), `INVALID_STATUS_TRANSITION`(이미 processing/completed/cancelled).

**비즈니스 규칙**

- 단건 #3 로직 재사용 — 상태 머신 검증·`processingAt` NULL 가드·snapshot 불변(ADR-0005) 모두 동일.
- 클라이언트는 본 호출 직전에 일괄 ZIP 다운로드(`POST /admin/orders/batch/export`, 07 §2)가 성공했음을 확인해야 함 — 다운로드 실패 시 호출하지 않음.
- `failed.length > 0`이면 운영자가 결과 모달에서 단건씩 재시도(`PATCH /admin/orders/:id/start-processing`). 자동 재시도 X — 실패 사유를 운영자가 직접 판단.

---

### 6. 운영자 대시보드 KPI

- **메서드 · 경로**: `GET /admin/dashboard`
- **설명**: `/admin` 화면의 KPI 5종(`todayPending`·`totalPending`·`totalProcessing`·`thisWeekCompleted`·`failedExportPending`)과 최근 7일 추이를 한 호출로 산출. 클라이언트는 응답 5종 중 앞 4종만 KPI 카드로 렌더하고 `failedExportPending`은 "처리해야 하는 건" 카드의 "실패 N" 카운트로 흡수한다(코드: `admin-kpi-cards.tsx`). "처리해야 하는 건"(AdminPendingList) 카드는 페이지네이션이 필요해 본 응답에 포함하지 않고 별도로 `GET /admin/orders?status=pending&sort=createdAt:asc&limit=5&offset=N`을 호출한다.
- **컨트롤러**: `AdminDashboardController`(`@Controller('admin/dashboard')`) — 기존 `AdminController`(prefix `admin/orders`)와 라우팅 충돌 회피.
- **요청 쿼리·본문**: 없음

**성공 응답** — `200 OK`

```json
{
  "kpi": {
    "todayPending": 3,
    "totalPending": 12,
    "totalProcessing": 5,
    "thisWeekCompleted": 8,
    "failedExportPending": 2
  },
  "weeklyTrend": [
    { "date": "2026-04-23", "pending": 2, "completed": 1 },
    { "date": "2026-04-24", "pending": 3, "completed": 0 },
    { "date": "2026-04-25", "pending": 1, "completed": 2 },
    { "date": "2026-04-26", "pending": 0, "completed": 3 },
    { "date": "2026-04-27", "pending": 4, "completed": 1 },
    { "date": "2026-04-28", "pending": 2, "completed": 0 },
    { "date": "2026-04-29", "pending": 1, "completed": 4 }
  ]
}
```

| 필드 | 타입 | 의미 |
|------|------|------|
| `kpi.todayPending` | number | 오늘(00:00 KST 이후) `createdAt` 들어온 주문 중 `status=pending` |
| `kpi.totalPending` | number | 전체 `status=pending` (deletedAt is null). `failedExportPending` 포함 |
| `kpi.totalProcessing` | number | 전체 `status=processing` |
| `kpi.thisWeekCompleted` | number | 이번 주 월요일 KST 00:00 ~ 지금 사이 `completedAt` |
| `kpi.failedExportPending` | number | `status=pending` + `lastExportFailureCode IS NOT NULL` (마지막 일괄 ZIP에서 실패한 채 남아있는 건). 0.4 신규 |
| `weeklyTrend` | array (정확히 7개) | 오래된 날짜 → 오늘 순. 데이터 없는 날짜는 0으로 채움 |
| `weeklyTrend[].date` | string | `YYYY-MM-DD` (KST 기준) |
| `weeklyTrend[].pending` | number | 그 날 `createdAt` 들어온 주문 수 (status 무관) |
| `weeklyTrend[].completed` | number | 그 날 `completedAt`이 채워진 주문 수 |

> **0.4 변경**: `oldestPending` 배열은 응답에서 **제거**. 대시보드가 페이지네이션 카드(`AdminPendingList`)로 교체되어 별도 호출(`GET /admin/orders?status=pending&limit=5&offset=N`)을 사용한다.

**에러**: 없음. 빈 결과는 0/[]로 표현.

**비즈니스 규칙**

- 시간 범위 산출은 모두 Asia/Seoul 기준. UTC 변환은 `admin.service.ts` 내부 KST 헬퍼(`startOfKstDay`·`startOfKstWeek`·`formatKstDate`) 한 곳에서 단일 처리.
- `weeklyTrend`는 단일 `$transaction` 안에서 7일 범위 `findMany`(createdAt + completedAt 두 쿼리)로 가져온 뒤 JS에서 KST 기준 일자(`YYYY-MM-DD`)로 그룹화 — Postgres timezone-aware `date_trunc`는 Prisma raw SQL이 필요하고 데이터 규모가 7일 × 수백건 수준이라 JS 그룹화로 단일화. 7일 빈 슬롯을 먼저 만든 뒤 채우므로 누락 일자는 0/0으로 표시된다.
- `failedExportPending`은 `where: { deletedAt: null, status: 'pending', lastExportFailureCode: { not: null } }` 단순 count. 위 KPI 산출 `$transaction`에 함께 묶임(서비스가 7개 쿼리 병렬).
