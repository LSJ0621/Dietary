# 03 — 대시보드 API

## 개요

- **자원**: (조회 전용 — 전용 엔티티 없음. `Project`·`DailyEntry`·`Order`를 집계)
- **한 줄 설명**: 메인 화면(`/`) 진입 시 한 번 호출. 활성 프로젝트 유무 및 최근 종료 주문 유무에 따라 응답 형태가 분기된다.
- **관련 PRD**: [prd/03-dashboard.md](../prd/03-dashboard.md)
- **관련 ERD**: [erd/01-project.md](../erd/01-project.md), [erd/02-daily-entry.md](../erd/02-daily-entry.md), [erd/04-order.md](../erd/04-order.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | GET | `/dashboard` | 메인 화면 상태(active/completed/empty)와 지표를 한 번에 반환 | FR-L1-DB01 ~ DB05 |

> 지표를 별도 엔드포인트(`/dashboard/metrics` 등)로 쪼개지 않는다. 메인 화면은 한 번의 라운드트립으로 모든 분기 정보를 결정해야 깜빡임이 없다.

---

## 상세

### 1. 대시보드 조회

- **메서드 · 경로**: `GET /dashboard`
- **설명**: 현재 상태를 `state` 필드로 분기해 반환. 클라이언트는 `state`에 따라 다른 컴포넌트를 렌더링한다.
- **요청**: 없음

**성공 응답** — `200 OK`

응답은 항상 `state` 키로 시작하고, 그 값에 따라 동반 필드가 달라진다.

#### 1.1 `state = "active"` — 활성 프로젝트 존재 (PRD 케이스 A)

```json
{
  "state": "active",
  "project": {
    "id": "clx1abc...",
    "name": "2026 봄 다이어트",
    "startDate": "2026-02-01",
    "endDate": "2026-04-30",
    "coverImagePath": "covers/clx1abc-cover.jpg"
  },
  "metrics": {
    "currentWeight": 65.20,
    "startWeight": 70.00,
    "weightChange": -4.80,
    "streak": 12,
    "totalDays": 89,
    "recordedDays": 42,
    "recordedToday": true,
    "progressPercentage": 47.19,
    "chart": [
      { "date": "2026-02-01", "weight": 70.00 },
      { "date": "2026-02-03", "weight": 69.50 }
    ]
  },
  "hasUnprocessedOrder": false
}
```

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `project.id` | string | ✗ | 활성 프로젝트 ID |
| `project.name` | string | ✗ | 이름 |
| `project.startDate` | string (YYYY-MM-DD) | ✗ | 시작일 |
| `project.endDate` | string (YYYY-MM-DD) | ✗ | 종료일 |
| `project.coverImagePath` | string | ✓ | 표지 이미지 경로. 미설정이면 `null` (BE-H2 — 별도 호출 절감) |
| `metrics.currentWeight` | number | ✓ | 가장 최근 기록의 체중. 체중 기록이 없으면 `null` |
| `metrics.startWeight` | number | ✓ | 시작 시점에 가장 가까운 기록의 체중. 없으면 `null` |
| `metrics.weightChange` | number | ✓ | `currentWeight - startWeight`. 둘 중 하나라도 없으면 `null` |
| `metrics.streak` | number | ✗ | 연속 기록일수 (오늘 또는 가장 최근 기록까지 끊김 없이 이어진 일수) |
| `metrics.totalDays` | number | ✗ | 프로젝트 총 일수 (`endDate - startDate + 1`) |
| `metrics.recordedDays` | number | ✗ | 기록이 있는 날짜 수 |
| `metrics.recordedToday` | boolean | ✗ | 오늘 날짜의 entry 존재 여부 (BE-H1 — 별도 `GET /entries/{today}` 호출 절감) |
| `metrics.progressPercentage` | number | ✗ | `recordedDays / totalDays * 100`, 소수점 2자리 |
| `metrics.chart` | array | ✗ | 체중 시계열. 체중이 기록된 날짜만 포함, 날짜순 오름차순 |
| `hasUnprocessedOrder` | boolean | ✗ | 활성 프로젝트의 `pending`/`processing` 주문 존재 여부 (BE-H4 — 미처리 주문 2차 CTA 분기) |

#### 1.2 `state = "completed"` — 최근 종료 프로젝트 존재 (PRD 케이스 B)

활성 프로젝트가 없고, "처리가 끝나지 않은 주문이 없는" 종료 프로젝트가 가장 최근에 1건 있을 때.

> **이 응답이 곧 자동 주문 제안 트리거** (FR-L2-O02). 클라이언트는 `state === "completed"` && `hasUnprocessedOrder === false`이면 "책으로 남기시겠어요?" 카드를 렌더링하고, 사용자가 수락하면 [05-order.md #4 미리보기](./05-order.md)로 이동시킨다. 별도 알림 엔드포인트는 만들지 않는다 — 메인 화면 진입의 `/dashboard` 한 번 호출로 결정된다.

```json
{
  "state": "completed",
  "project": {
    "id": "clx0xyz...",
    "name": "2025 겨울 다이어트",
    "startDate": "2025-11-01",
    "endDate": "2026-01-31",
    "coverImagePath": "covers/clx0xyz-cover.jpg",
    "totalRecordedDays": 78,
    "weightChange": -3.20
  },
  "hasUnprocessedOrder": false
}
```

| 필드 | 타입 | nullable | 설명 |
|------|------|----------|------|
| `project.id` | string | ✗ | 최근 종료 프로젝트 ID |
| `project.name` | string | ✗ | 이름 |
| `project.startDate` | string | ✗ | 시작일 |
| `project.endDate` | string | ✗ | 종료일 |
| `project.coverImagePath` | string | ✓ | 표지 이미지 경로. 미설정이면 `null` (BE-H2 — case B 자동 주문 제안 카드 썸네일용) |
| `project.totalRecordedDays` | number | ✗ | 기록일수 |
| `project.weightChange` | number | ✓ | 체중 변화량. 산출 불가 시 `null` |
| `hasUnprocessedOrder` | boolean | ✗ | 본 케이스 진입 조건상 항상 `false`. 향후 상태 안내 분기에 대비해 명시 노출 |

#### 1.3 `state = "empty"` — 프로젝트 자체가 없음 (PRD 케이스 C)

```json
{
  "state": "empty"
}
```

다른 키 없음. 클라이언트는 "새 프로젝트 시작" CTA만 노출.

---

## 분기 판정 로직

서버는 다음 순서로 `state`를 결정한다.

1. 활성 프로젝트(`status = 'active' AND deletedAt IS NULL`)가 있는가?
   - 있으면 → `active` (자동 종료 lazy 전이 적용 후 다시 판정. 종료일 지났으면 `completed`로 전이된 뒤 2번으로 진행)
2. 종료 프로젝트 중 가장 최근(`endDate` 기준)에 1건이 있고, 그 프로젝트의 `pending`/`processing` 주문이 없는가?
   - 그렇다면 → `completed`
   - 아니면 → 다음 단계
3. 그 외 → `empty`

> "처리가 끝나지 않은 주문"의 정의: `Order.status IN ('pending', 'processing') AND deletedAt IS NULL`. 완료(`completed`)·취소(`cancelled`) 주문은 신규 주문 제안에 영향 없음.

---

## 비즈니스 규칙

- **FR-L1-DB01** `currentWeight`·`startWeight`·`weightChange` — 시작·최근 체중 모두 "체중이 기록된 날짜 중" 가장 가까운 값. 체중을 한 번도 입력 안 했으면 모두 `null`.
- **FR-L1-DB02** `metrics.chart` — 체중이 `null`인 날짜는 점을 찍지 않는다 (선이 끊기는 게 의도).
- **FR-L1-DB03** `metrics.streak` — 활성 프로젝트의 마지막 기록일부터 거꾸로 세어 연속된 날짜 수. 오늘 기록이 없으면 streak은 0이 아니라 마지막 기록일 기준으로 계산한다.
- **FR-L1-DB04** `metrics.progressPercentage` — `(recordedDays / totalDays) * 100`을 소수점 2자리로 반올림.
- **FR-L1-DB05** 케이스 B/C 분기는 위의 "분기 판정 로직"을 따른다.

---

## 에러

`200 OK` 외에는 발생하지 않는다 — 어떤 상태에서도 `state` 분기로 표현 가능. 5xx만이 예외 상황.
