# 04 — 탐색 API

## 개요

- **자원**: `DailyEntry` (조회 전용)
- **한 줄 설명**: 달력 뷰에서 월별 "기록 보유 날짜"를 빠르게 받아오는 전용 엔드포인트.
- **관련 PRD**: [prd/04-browse.md](../prd/04-browse.md)
- **관련 ERD**: [erd/02-daily-entry.md](../erd/02-daily-entry.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 리스트 뷰(`GET /projects/:projectId/entries`)와 날짜 상세(`GET /projects/:projectId/entries/:date`)는 [02-daily-entry.md §1.2, §1.3](./02-daily-entry.md)에서 정의된 엔드포인트를 그대로 재사용한다. 본 문서는 달력 뷰 전용 엔드포인트만 다룬다.

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | GET | `/projects/:projectId/calendar?month=YYYY-MM` | 월별 기록 보유 날짜 목록 | FR-L1-V01 |

> 02-daily-entry에서 재사용: `GET /projects/:projectId/entries` (리스트 — FR-L1-V02), `GET /projects/:projectId/entries/:date` (상세 — FR-L1-V03).

---

## 상세

### 1. 월별 달력 조회

- **메서드 · 경로**: `GET /projects/:projectId/calendar`
- **설명**: 지정한 월 안에서 기록이 존재하는 날짜만 모아서 반환. 달력 컴포넌트의 하이라이트 표시에 사용.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `projectId` | string (cuid) | ✓ | 대상 프로젝트 (활성·종료 무관) |

**쿼리 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `month` | string (YYYY-MM) | ✓ | 조회 대상 월 (예: `"2026-04"`) |

**성공 응답** — `200 OK`

```json
{
  "month": "2026-04",
  "daysWithRecords": ["2026-04-01", "2026-04-03", "2026-04-04", "2026-04-20"]
}
```

| 필드 | 타입 | 설명 |
|------|------|------|
| `month` | string (YYYY-MM) | 요청한 월 (에코) |
| `daysWithRecords` | array of string (YYYY-MM-DD) | 해당 월에서 `DailyEntry`가 존재(soft delete 제외)하는 날짜. 오름차순 |

**에러**

| 상태 | code | 조건 |
|------|------|------|
| 404 | `PROJECT_NOT_FOUND` | 프로젝트 없음 |
| 400 | `INVALID_MONTH_FORMAT` | `month`가 `YYYY-MM` 형식이 아님 |

**비즈니스 규칙**

- 응답 범위는 요청 월 한정. 프로젝트 기간(`startDate`~`endDate`) 밖의 날짜는 애초에 기록이 없으므로 자연스럽게 빈 결과.
- 페이지네이션 없음 — 한 달 최대 31개 날짜라 페이로드가 작다.
- 정렬: 날짜 오름차순.
