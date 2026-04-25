# 07 — 익스포트 API

## 개요

- **자원**: `Order` (ZIP 표현)
- **한 줄 설명**: 관리자 시점에서 주문 1건을 `manifest.json` + `images/`로 구성된 ZIP 한 파일로 다운로드한다.
- **관련 PRD**: [prd/07-export.md](../prd/07-export.md)
- **관련 ERD**: [erd/04-order.md §3 (snapshot)](../erd/04-order.md), [erd/04-order.md §3.2 (경로 변환)](../erd/04-order.md)
- **관련 spec (계약)**: [spec/manifest-schema.md](../spec/manifest-schema.md) — ZIP 내부 구조·manifest 전체 스키마·파일명 규칙
- **관련 ADR**: [adr/0006-export-format-zip.md](../adr/0006-export-format-zip.md)
- **공통 규칙**: [README.md §3](./README.md#3-공통-규칙)

> 본 문서는 **HTTP 계약**(요청·응답 헤더·상태 코드)만 다룬다. ZIP 내부 구조와 `manifest.json` 스키마는 위 spec 문서가 단일 관리한다.

---

## 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | PRD FR |
|---|--------|------|------|--------|
| 1 | GET | `/admin/orders/:id/export` | 주문 ZIP 다운로드 | FR-L3-E01, E02, E03, E04, E05 |

> **FR-L3-E06 자동 전이는 두 엔드포인트의 시퀀스로 만족된다.** 본 엔드포인트는 상태를 변경하지 않고, [06-admin.md #3 `start-processing`](./06-admin.md)이 `pending → processing` 전이를 담당한다. 클라이언트는 `start-processing` 호출이 200을 받은 직후 본 엔드포인트를 호출해 ZIP을 받는다 — 이 두 호출이 묶여서 "익스포트 트리거 시 처리 중 자동 전이"(FR-L3-E06) 요구사항을 충족한다.

---

## 상세

### 1. 주문 ZIP 다운로드

- **메서드 · 경로**: `GET /admin/orders/:id/export`
- **설명**: 주문에 박제된 `snapshot`을 spec(`manifest-schema.md`) 형식으로 직렬화하고, 참조 이미지를 ZIP에 함께 패키징해 스트리밍 다운로드한다.

**경로 파라미터**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `id` | string (cuid) | ✓ | 주문 ID |

**요청 본문**: 없음

**성공 응답** — `200 OK`

| 헤더 | 값 |
|------|------|
| `Content-Type` | `application/zip` |
| `Content-Disposition` | `attachment; filename="order-{id}.zip"` |
| `Content-Length` | (ZIP 바이트 크기) |

본문: ZIP 바이너리 스트림. 내부 구조는 spec 문서(`docs/spec/manifest-schema.md`)가 단일 관리한다. 본 명세는 다음 사실만 약속한다:

- ZIP 루트에 `manifest.json` 1개 + `images/` 디렉토리.
- `manifest.json`은 snapshot에서 키명·이미지 경로를 spec 규칙에 따라 변환한 결과물.
- 이미지는 ERD `04-order.md §3.2`의 변환 규칙으로 `images/` 안에 재배치된다 (`photoSourcePath` → `photoPath`).
- `manifest.json`에는 주문의 **상태 정보가 포함되지 않는다** (PRD 07 "상태 정보 비노출 원칙"). `status`·`processingAt`·`completedAt`·`cancelledAt`·`deletedAt`은 모두 제외.

**에러**

응답이 ZIP 바이너리이므로 에러 시에는 본문을 JSON으로 반환한다.

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 |
| 422 | `EXPORT_NOT_AVAILABLE` | 주문 상태가 `pending`인 채 호출됨. 익스포트는 `processing`/`completed`에서만 허용 (운영 안전 장치) |
| 500 | `EXPORT_FAILED` | 이미지 파일 누락·ZIP 생성 실패. 서버 로그를 확인 |

> 에러 응답일 때만 `Content-Type: application/json`. 성공 시에만 `application/zip`.

**비즈니스 규칙**

- FR-L3-E01 ZIP 한 건 — 응답 본문은 정확히 ZIP 1개. 다운로드 분할·청크 형태는 사용하지 않는다 (HTTP chunked transfer는 허용).
- FR-L3-E03 1:1 매핑 — `manifest.json`은 snapshot의 `cover`·`dailyPages`·`summary`와 동일한 트리. 변환 대상은 spec §5의 "이미지 경로 키 이름·값" 두 가지뿐.
- FR-L3-E04 예측 가능한 파일명 — spec(`manifest-schema.md`)이 정의. 본 명세는 그 규칙을 그대로 준수한다.
- FR-L3-E05 요약 통계 박제 — `summary`는 주문 생성 시점에 박제된 값 그대로. 다운로드 시 재계산하지 않는다.
- 요청은 멱등 — 같은 주문에 대해 여러 번 호출해도 동일한 ZIP을 반환한다 (ZIP 바이트 동일성은 압축 라이브러리에 따라 달라질 수 있으나, 내용은 동일). 호출이 상태를 변경시키지 않는다.

---

## 디버깅 체크리스트

- ZIP을 받았는데 이미지가 비었다면? — `Meal.imagePath`(서버 원본)가 디스크에 없을 가능성. ERD `03-meal.md §4.2`의 "원본 덮어쓰기 금지" 규칙이 위반됐는지 점검.
- `manifest.json`에 빈 `meals` 슬롯이 `null`이 아니라 누락됐다면? — spec과 어긋남. 4슬롯 고정 키를 항상 직렬화해야 한다 (ERD `04-order.md §3` 구조 일관 원칙).
- `Content-Disposition`이 `inline`으로 떨어져 브라우저가 새 탭을 연다면? — NestJS 응답에서 헤더가 누락된 것. `attachment`로 강제.
