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
| 2 | POST | `/admin/orders/batch/export` | 여러 주문을 단일 ZIP(주문별 폴더)으로 다운로드 | FR-L3-E01 보강 |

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

> 응답은 archiver 의 chunked 스트리밍으로 흘러간다. 서버가 `Content-Length` 를 미리 set 하지 않으므로 클라이언트는 `Transfer-Encoding: chunked` 로 받는다.

본문: ZIP 바이너리 스트림. 내부 구조는 spec 문서(`docs/spec/manifest-schema.md`)가 단일 관리한다. 본 명세는 다음 사실만 약속한다:

- ZIP 루트에 `manifest.json` 1개 + `images/` 디렉토리.
- `manifest.json`은 snapshot에서 키명·이미지 경로를 spec 규칙에 따라 변환한 결과물.
- 이미지는 ERD `04-order.md §3.2`의 변환 규칙으로 `images/` 안에 재배치된다 (`photoSourcePath` → `photoPath`).
- `manifest.json` 최상위에는 본체 메타 두 필드가 함께 노출된다: `orderId` (역추적용) · `quantity` (제작 권수, ≥1). 둘 다 snapshot 외부 — Order 본체 컬럼에서 직접 주입되며 ADR-0005 불변 정책을 보존한다 (ADR-0007).
- `manifest.json`에는 주문의 **상태 정보가 포함되지 않는다** (PRD 07 "상태 정보 비노출 원칙"). `status`·`processingAt`·`completedAt`·`cancelledAt`·`deletedAt`은 모두 제외.

**에러**

응답이 ZIP 바이너리이므로 에러 시에는 본문을 JSON으로 반환한다.

| 상태 | code | 조건 |
|------|------|------|
| 404 | `ORDER_NOT_FOUND` | 주문 없음 또는 soft delete |
| 500 | `EXPORT_FAILED` | 이미지 파일 누락·ZIP 생성 실패. 서버 로그를 확인 |

> 에러 응답일 때만 `Content-Type: application/json`. 성공 시에만 `application/zip`.

> **상태 검증 없음** — 본 엔드포인트는 `pending` 포함 모든 `OrderStatus` 에서 ZIP 생성을 허용한다. "ZIP 다운로드 → 처리 중 전이"는 클라이언트가 `export → start-processing` 시퀀스로 보장한다(FR-L3-E06).

**비즈니스 규칙**

- FR-L3-E01 ZIP 한 건 — 응답 본문은 정확히 ZIP 1개. 다운로드 분할·청크 형태는 사용하지 않는다 (HTTP chunked transfer는 허용).
- FR-L3-E03 1:1 매핑 — `manifest.json`은 snapshot의 `cover`·`dailyPages`·`summary`와 동일한 트리. 변환 대상은 spec §5의 "이미지 경로 키 이름·값" 두 가지뿐.
- FR-L3-E04 예측 가능한 파일명 — spec(`manifest-schema.md`)이 정의. 본 명세는 그 규칙을 그대로 준수한다.
- FR-L3-E05 요약 통계 박제 — `summary`는 주문 생성 시점에 박제된 값 그대로. 다운로드 시 재계산하지 않는다.
- 요청은 멱등 — 같은 주문에 대해 여러 번 호출해도 동일한 ZIP을 반환한다 (ZIP 바이트 동일성은 압축 라이브러리에 따라 달라질 수 있으나, 내용은 동일). 호출이 상태를 변경시키지 않는다.

---

---

### 2. 다중 주문 ZIP 다운로드 (부분 성공 허용)

- **메서드 · 경로**: `POST /admin/orders/batch/export`
- **컨트롤러**: 기존 `ExportController`(prefix `admin/orders`) 그대로 — 단건 §1과 도메인·prefix 일관.
- **설명**: 여러 주문을 **단일 ZIP** 한 파일로 묶어 다운로드. 각 주문은 ZIP 내부 폴더 `order-{id}/`로 분리.
- **정책 (0.4 변경)**: 한 건이라도 실패해도 전체 거부 X. **성공 건만 ZIP에 담고**, 실패 건은 응답 헤더 `X-Export-Result`에 메타로 분리. 실패 건은 `Order.lastExportFailureCode`/`At` 컬럼에 영구 박제. 성공 건은 두 컬럼 NULL로 리셋.

**요청 본문**

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `ids` | string[] | ✓ | 주문 ID 배열. 1 ≤ 길이 ≤ 50 |

**성공 응답** — `200 OK`

| 헤더 | 값 |
|------|------|
| `Content-Type` | `application/zip` |
| `Content-Disposition` | `attachment; filename="books-batch-YYYYMMDD.zip"` (날짜 KST 기준) |
| `X-Export-Result` | URL-encoded JSON: `{ success: string[], failed: { id, errorCode, message }[] }`. 클라가 `decodeURIComponent` 후 `JSON.parse` |
| `Access-Control-Expose-Headers` | `X-Export-Result, Content-Disposition` (브라우저가 fetch에서 읽을 수 있도록 노출) |

> 단건과 동일하게 archiver 가 chunked 스트리밍으로 응답을 흘려보낸다. `Content-Length` 는 미리 설정되지 않는다.

`X-Export-Result` 페이로드 예시(URL-encoding 전):
```json
{
  "success": ["clxo1abc...", "clxo2def..."],
  "failed": [
    { "id": "clxo3xyz...", "errorCode": "EXPORT_FAILED", "message": "이미지를 찾을 수 없습니다." },
    { "id": "clxo4ghi...", "errorCode": "ORDER_NOT_FOUND", "message": "주문을 찾을 수 없습니다." }
  ]
}
```

본문: ZIP 바이너리 스트림. 내부 구조 — **성공한 주문만** 폴더로 들어감:

```
books-batch-20260429.zip
├── order-{id1}/                  ← success 배열의 id만
│   ├── manifest.json
│   └── images/...
├── order-{id2}/
│   ├── manifest.json
│   └── images/...
└── ...
```

- 폴더 prefix `order-{id}/`만 추가, 그 안 구조는 단건 ZIP과 1:1 동일.
- 단건 §1의 모든 비즈니스 규칙(이미지 경로 변환·상태 정보 비노출 등) 그대로 적용.
- **모든 ids가 실패 시**: 빈 ZIP(폴더 0개)을 응답하되 헤더는 정상 — 클라가 헤더의 `failed` 배열로 결과 모달 표시.

**에러**

요청 자체 검증 실패만 비-200으로 반환. 개별 항목 실패는 200 응답의 `X-Export-Result.failed` 배열로 표현.

| 상태 | code | 조건 |
|------|------|------|
| 400 | `VALIDATION_FAILED` | `ids` 배열 비어있음 / 길이 50 초과 / 문자열 아님 |

개별 항목 실패는 200 안에서 분리:
- `ORDER_NOT_FOUND` — id가 존재하지 않음 또는 soft delete
- `EXPORT_FAILED` — 이미지 파일이 디스크에 없음 등

> 일괄 시퀀스도 단건 §1과 동일하게 **status 검증을 두지 않는다** — ZIP 받는 시점이 `pending` 인 것이 정상이며, 처리 중 전이는 클라이언트의 후속 `start-processing` 시퀀스가 담당한다.

**영구 추적 정책 (0.4 신규)**

- 실패 건: `UPDATE Order SET lastExportFailureCode = '{ErrorCode}', lastExportFailureAt = now() WHERE id = '{id}'`
- 성공 건: `UPDATE Order SET lastExportFailureCode = NULL, lastExportFailureAt = NULL WHERE id = '{id}'` (재시도 성공 케이스 정리)
- 모든 update 는 controller 가 `archive.finalize()` 를 호출하기 전에 완료된다. 도메인별 처리 순서는 `archive append → DB update`(성공·실패 동일), 모든 항목 처리 후 controller 가 `finalize` 로 마감
- 실패 건의 `status`는 그대로 유지 (보통 `pending`). 상태 머신 미변경 — failure 마크는 메타일 뿐
- ADR-0005 영향 없음 — `snapshot` 컬럼 변경 X

**비즈니스 규칙**

- 멱등 — 같은 ids 배열로 여러 번 호출해도 동일한 결과 (단, 실패 건이 다음 호출에서 이미지 복구되면 성공으로 바뀜)
- 일괄 시퀀스: 본 호출 200 → 클라가 헤더의 `success` 배열로 `PATCH /admin/orders/batch/start-processing` 호출 (06 §5)
- 클라는 `failed` 건은 다음 단계(start-processing) 호출 안 함 — ZIP에 안 담겼으므로 처리중 전이도 무의미
- 단건 `createExport(orderId)` 헬퍼를 폴더 prefix + try/catch로 감싸 재사용 — manifest builder·이미지 변환 로직 그대로

---

## 디버깅 체크리스트

- ZIP을 받았는데 이미지가 비었다면? — `Meal.imagePath`(서버 원본)가 디스크에 없을 가능성. ERD `03-meal.md §4.2`의 "원본 덮어쓰기 금지" 규칙이 위반됐는지 점검.
- `manifest.json`에 빈 `meals` 슬롯이 `null`이 아니라 누락됐다면? — spec과 어긋남. 4슬롯 고정 키를 항상 직렬화해야 한다 (ERD `04-order.md §3` 구조 일관 원칙).
- `Content-Disposition`이 `inline`으로 떨어져 브라우저가 새 탭을 연다면? — NestJS 응답에서 헤더가 누락된 것. `attachment`로 강제.
