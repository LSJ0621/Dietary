# 09 — 관리자 주문 처리 + ZIP 익스포트 (`/admin` · `/admin/orders/{id}`)

- **문서 버전**: 0.1
- **연관 PRD**: [06-admin.md](../prd/06-admin.md), [07-export.md](../prd/07-export.md) (Lv3 핵심 산출물)
- **연관 ERD**: [04-order.md](../erd/04-order.md) (특히 §3 snapshot 전체 노출 — 관리자 시점, §5.2 상태 전이 매트릭스)
- **연관 ADR**: [0005-order-snapshot-policy.md](../adr/0005-order-snapshot-policy.md), [0006-export-format-zip.md](../adr/0006-export-format-zip.md)
- **연관 spec**: [manifest-schema.md](../spec/manifest-schema.md) (ZIP 내부 구조·manifest 전체 스키마)
- **연관 API**: `GET /admin/orders` · `GET /admin/orders/{id}` · `PATCH /admin/orders/{id}/start-processing` · `PATCH /admin/orders/{id}/complete` · **`GET /admin/orders/{id}/export`** (ZIP 스트림)
- **연관 코드**: 신규 — `frontend/src/app/admin/page.tsx`, `frontend/src/app/admin/orders/[id]/page.tsx`
- **사이드바 정책**: **의도적 제외** (PRD 06 — 운영자 시점이라 일반 사용자 사이드바와 분리). 활성 메뉴 강조도 X (00-layout §3.3). 평가자가 직접 `/admin` 입력으로 접근

---

## 1. 목적

> "파트너(가상 스위트북)가 접수된 주문을 ZIP으로 받고, 인쇄가 끝나면 완료 처리하는 곳."

Lv3 평가의 핵심 산출물. *"ZIP 내보내기 & 처리 시작"* 원클릭이 본 화면의 정체성 — 파트너가 한 번의 클릭으로 manifest+이미지가 담긴 ZIP을 받고, 같은 동작이 주문을 `pending → processing`으로 전이시킨다(FR-L3-E06).

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 |
|---|---|
| 직접 URL `/admin` | 평가자 (PRD 06 FR-L2-A01 — 인증 없이 접근) |
| 직접 URL `/admin/orders/{id}` | 평가자 또는 `/admin` 행 클릭 |

### 이탈
| 액션 | 라우트 |
|---|---|
| `/admin` 행 클릭 | `/admin/orders/{id}` |
| `/admin/orders/{id}` ← 뒤로 | `/admin` |
| **"ZIP 내보내기 & 처리 시작" 클릭** | (페이지 유지) — `PATCH .../start-processing` 200 → `GET .../export` 호출 → 브라우저 ZIP 다운로드 + 상태 timeline 업데이트 |
| **"완료 처리" 클릭** | (페이지 유지) — `PATCH .../complete` → 상태 timeline 업데이트 |

---

## 3. 상태 분기

### 3.1 `/admin` (테이블)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Table** | 주문 ≥ 1건 | §5 테이블 + 상태 필터 + 정렬 + 페이지네이션 |
| **EmptyAll** | 주문 0건 | *"아직 처리할 주문이 없습니다."* + (보조) "/orders 목록 확인" 링크 |
| **EmptyFiltered** | `?status=X` 필터로 0건 | *"이 상태의 주문이 없습니다."* + "전체 보기" 링크 |
| **Loading** | 첫 fetch | 테이블 행 skeleton |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

### 3.2 `/admin/orders/{id}` (상세)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Detail** | `GET /admin/orders/{id}` 200 | §5 상세 (메타 + cover + summary + **dailyPages 전체** + 상태 timeline + 액션) |
| **OrderNotFound** | 404 `ORDER_NOT_FOUND` | Next.js `notFound()` |
| **Exporting** | ZIP 다운로드 진행 중 | 액션 버튼 disabled + 스피너 + *"ZIP 만들고 있어요…"* |
| **TransitionInvalid** | 사용자가 직접 URL 진입 후 잘못된 전이 시도 (`409 INVALID_STATUS_TRANSITION`) | 토스트 안내 + 상세 새로고침 |

---

## 4. 레이아웃

> **데스크탑 우선** — 운영자 화면이라 모바일 비중 낮음. <768px도 동작은 하지만 디자인 디테일은 데스크탑 1순위.

### `/admin` (≥1024px)
```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │ 관리자 — 주문 처리                            │
│         │ 모두 N건 (접수 N · 처리 중 N · 완료 N · 취소 N) │
│         │                                              │
│         │ [전체] [접수] [처리 중] [완료] [취소]   정렬 ▾ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ ID | 프로젝트명 | 기간 | 상태 | 생성일      │ │
│         │ ├──────────────────────────────────────────┤ │
│         │ │ clxo... | 2026 봄 | 02.01~04.30 | 접수 |…│ │
│         │ │ clxo... | 2025 겨울| 11.01~01.31 | 완료 |…│ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ◀ 1 / 3 ▶                                   │
└─────────┴──────────────────────────────────────────────┘
```

### `/admin/orders/{id}` (≥1024px)
```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │ ← 주문 목록으로                               │
│         │                                              │
│         │ ┌────────┬───────────────────────────────┐   │
│         │ │ 표지    │ 주문 #clxo1abc...               │   │
│         │ │ 4:5    │ 2026 봄 다이어트                │   │
│         │ │        │ 2026.02.01 ~ 2026.04.30        │   │
│         │ │        │ 접수 4월 25일 17:33             │   │
│         │ └────────┴───────────────────────────────┘   │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 진행 상황 (timeline)                      │ │
│         │ │ ● 접수 — ○ 처리 중 — ○ 완료                │ │
│         │ ├──────────────────────────────────────────┤ │
│         │ │ [📦 ZIP 내보내기 & 처리 시작]             │ │
│         │ │ (pending에서만 활성)                      │ │
│         │ │                                          │ │
│         │ │ [✓ 완료 처리]                             │ │
│         │ │ (processing에서만 활성)                   │ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 요약 통계 (snapshot.summary)              │ │
│         │ │ 시작 70.0 → 마지막 65.2 (-4.8)            │ │
│         │ │ 평균 1850kcal · 탄 220 · 단 110 · 지 65    │ │
│         │ │ 기록 일수 42                              │ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 일일 페이지 전체 (snapshot.dailyPages)    │ │
│         │ │ ▼ 펼침 (기본 접힘 — 길이 부담)             │ │
│         │ │ 2026-02-01  체중 70.0  회고…              │ │
│         │ │  · 아침: 토스트와 계란 (탄 60 단 20 …)     │ │
│         │ │  · 점심: …                                │ │
│         │ │ 2026-02-03  …                            │ │
│         │ └──────────────────────────────────────────┘ │
└─────────┴──────────────────────────────────────────────┘
```

---

## 5. 컴포넌트 인벤토리

### 5.1 `/admin` 페이지 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| 페이지 제목 (h2) | "관리자 — 주문 처리" | 정적 |
| 보조 텍스트 | `모두 ${total}건 (접수 N · 처리 중 N · 완료 N · 취소 N)` | 클라이언트 집계 또는 BE-AD1 |
| 상태 필터 칩 (5종) | "전체"·"접수"·"처리 중"·"완료"·"취소" — 00-layout §6.2 색 | URL `?status=` |
| 정렬 드롭다운 | "최신순"(`createdAt:desc` 기본) / "오래된 순"(`createdAt:asc`) | URL `?sort=` |

### 5.2 주문 테이블
| 컬럼 | 표시 | 출처 |
|---|---|---|
| ID | 마지막 6자리 (예: `…1abc23`) — full id는 hover tooltip | `id` |
| 프로젝트명 | 텍스트 | `projectName` |
| 기간 | `2026.02.01 ~ 2026.04.30 · 89일` | `rangeStart`·`rangeEnd` |
| 상태 | 뱃지 (00-layout §6.2 4종) | `status` |
| 생성일 | `2026.4.25 17:33` (한국어 단일 포맷) | `createdAt` |
| 행 클릭 | `/admin/orders/{id}` | stretched-link 또는 `<tr role="link">` |

### 5.3 페이지네이션
*"이전 페이지"·"다음 페이지"* 또는 숫자 페이지. 03-history *"더 꺼내기"* 패턴은 운영자 화면엔 부적합 — **숫자 페이지 컨트롤** 권장.

### 5.4 `/admin/orders/{id}` 상세 메타·표지
| 영역 | 표시 | 출처 |
|---|---|---|
| ← 주문 목록으로 | `/admin` | — |
| 책 표지 (4:5 thumb) | `cover.coverSourcePath` 또는 placeholder | `snapshot.cover.coverSourcePath` |
| 주문 ID | `주문 #clxo1abc...` (전체 표시 — 운영자 시점이라 풀 ID OK) | `id` |
| 책 제목 | `cover.title` | API |
| 기간 | `cover.period` | API |
| 접수 시각 | `4월 25일 17:33 접수` | `createdAt` |

### 5.5 진행 상황 timeline (4단계 + 취소 분기)
| 단계 | 표시 조건 | 발화 시각 |
|---|---|---|
| 접수 | 항상 도달 | `createdAt` |
| 처리 중 | `processingAt !== null` | `processingAt` |
| 완료 | `completedAt !== null` | `completedAt` |
| 취소 | `cancelledAt !== null` | 일반 timeline 대신 박스 *"취소된 주문"* + 시각 |

### 5.6 액션 바 (PRD 06 핵심)
| 버튼 | 노출 조건 | 동작 |
|---|---|---|
| **📦 ZIP 내보내기 & 처리 시작** | `status === "pending"`만 | ① 다이얼로그 *"이 주문의 책을 ZIP으로 내려받고, 동시에 처리 중 상태로 바꿉니다."* → ② `PATCH .../start-processing` 호출 → ③ 200이면 즉시 `GET .../export` 호출 → ④ 응답 Blob을 `URL.createObjectURL` + `<a download>` 트리거로 브라우저 다운로드 → ⑤ 상세 새로고침 (timeline 갱신) |
| ✓ 완료 처리 | `status === "processing"`만 | 다이얼로그 *"이 주문을 완료 처리합니다. 인쇄가 끝났는지 확인했나요?"* → `PATCH .../complete` → 상세 새로고침 |
| (액션 없음) | `completed` / `cancelled` | 안내 *"이 주문은 종결됐어요."* |

> **원클릭 = 두 호출의 시퀀스**(API 07 §1 주석 참조). 클라이언트가 `start-processing` 200 받은 직후 `export`로 자동 이동해야 함. 두 호출 사이 사용자 입력 X — 단일 액션처럼 보이게.

### 5.7 요약 통계 카드
04-book §5.2 표지 통계와 동일 필드 — `cover.startWeight`·`endWeight` + `summary.weightChange`·`averageCalories`·`averageMacros`·`totalRecordedDays`.

### 5.8 일일 페이지 전체 (관리자 시점만 노출)
| 영역 | 표시 |
|---|---|
| 펼침/접힘 토글 | 기본 접힘 (길이 부담) |
| 펼친 상태 | `snapshot.dailyPages[]` 전체 — 각 페이지: 날짜·체중·회고 + 끼니 4슬롯(사진 thumb·음식명·매크로 4종·칼로리) |
| 사진 클릭 | 라이트박스 (04-book §5.3.2 재사용) |

> 사용자 시점(/orders/{id})은 dailyPages 비노출 — API 05-order §"snapshot 노출 정책". 본 화면만 전체 펼침. 파트너가 ZIP 만들기 전에 책 내용을 검토하는 용도.

### 5.9 ZIP 다운로드 진행 안내
- 다운로드 호출 직후 액션 영역에 *"ZIP을 만들고 있어요… 잠시만요"* 토스트 또는 인라인
- 완료 시 토스트 *"ZIP을 내려받았어요."* + 파일명 표시 (`order-{id}.zip`)
- 실패 시 토스트 + 재시도 가능 (status는 이미 processing이므로 export만 재호출)

### 5.10 부분 실패 안전망 (start-processing 200 후 export 실패)
- 다이얼로그 *"상태는 처리 중으로 바뀌었지만 ZIP을 만드는 데 실패했어요. ZIP만 다시 받으시겠어요?"* + "다시 받기" 버튼 → `GET .../export`만 재호출
- status 롤백은 X (서버 의미상 처리 시작은 진행됨 — 인쇄 준비 단계 진입)

---

## 6. 표시·입력 데이터 ↔ 출처 매핑

| UI | 출처 | 비고 |
|---|---|---|
| 테이블 메타 | `GET /admin/orders?status&sort&limit&offset` | RSC 1회 + 페이지네이션. **응답에 `counts` 포함**(BE-AD1 ✅) |
| 상태 카운트 | `GET /admin/orders` 응답의 `counts: {pending,processing,completed,cancelled}` (BE-AD1 ✅) | status 필터 무관하게 풀 전체에서 산출. 별도 호출 불필요 |
| 상세 메타·표지·timeline·요약 | `GET /admin/orders/{id}` 응답 (`AdminOrderResponseDto` — snapshot 전체 포함) | API 06 §2 |
| dailyPages 전체 | `GET /admin/orders/{id}` 응답 `snapshot.dailyPages[]` | 사용자 시점 응답엔 없음 |
| ZIP 내보내기 시퀀스 | `PATCH .../start-processing` → 200 → `GET .../export` (Blob 응답) | API 06 §3 + API 07 §1 |
| 완료 처리 | `PATCH .../complete` | API 06 §4 |

---

## 7. 인터랙션

| 인터랙션 | 동작 |
|---|---|
| `/admin` 진입 | RSC fetch + 테이블 렌더 |
| 상태 칩 클릭 | URL `?status=` 갱신 → 재fetch |
| 정렬 드롭다운 | URL `?sort=` 갱신 |
| 행 클릭 | `/admin/orders/{id}` |
| 페이지네이션 | URL `?offset=` 갱신 |
| 상세 진입 | RSC fetch (snapshot 전체) |
| dailyPages 펼침 토글 | 클라이언트 상태 |
| 일일 페이지 사진 클릭 | 라이트박스 (04-book Lightbox 재사용) |
| **"ZIP 내보내기 & 처리 시작" 클릭** | 다이얼로그 → start-processing 200 → export Blob → 브라우저 다운로드 → 상세 새로고침 |
| 부분 실패 (export 단계) | 다이얼로그 *"ZIP만 다시 받기"* + 재호출 |
| "완료 처리" 클릭 | 다이얼로그 → complete → 상세 새로고침 |
| 잘못된 전이 시도 (409) | 토스트 + 새로고침 |

---

## 8. 반응형

| 폭 | `/admin` | `/admin/orders/{id}` |
|---|---|---|
| ≥1280 | 풀 테이블 (5컬럼) | 좌(메타·표지) + 우(timeline·액션) 2열 + 하단 dailyPages 펼침 |
| 1024-1279 | 동일 | 동일 (폭 축소) |
| 768-1023 | 테이블 폭 축소 + ID·생성일 컬럼 숨김 | 세로 스택 |
| <768 | 테이블 → 카드 (운영 화면이라 사실상 비주류) | 세로 스택 |

> 모바일은 **동작만 보장**, 디자인 디테일은 데스크탑 1순위.

---

## 9. 접근성

- 테이블은 시맨틱 `<table>` + `<thead>`/`<tbody>`/`<th scope="col">`/`<tr>`/`<td>` (운영자 화면이라 시맨틱 정공법)
- 행 클릭은 `<tr>` 내부 첫 셀에 `<a>` stretched-link, 또는 `<tr>` `onClick` + 행 `tabindex="0"` + `aria-label="주문 {id} 상세"`
- 상태 칩·뱃지·timeline 색만으로 의미 전달 X (텍스트 라벨 병기)
- ZIP 다운로드 액션은 두 단계 다이얼로그 (운영 액션이라 사고 방지)
- 부분 실패 안내는 토스트 + 다이얼로그 (사용자 인지 보장)
- 페이지 헤딩 위계: h1(SiteHeader) / h2(페이지 제목 또는 책 제목) / h3(섹션: 진행 상황·요약·일일 페이지)

---

## 10. NON-GOAL

- 인증·권한 (FR-L2-A01 — 과제 범위상 인증 없음)
- 주문 검색 (ID 또는 프로젝트명 검색) — 페이지네이션·필터로 충분
- 주문 메모·내부 주석 (운영자 메모 같은 것)
- 일괄 상태 전이 (체크박스 다중 선택)
- ZIP 미리보기 (다운로드 전 manifest 확인) — 다운로드만
- 상태 자유 전이 (예: `completed → pending` 되돌리기) — ERD §5.2 매트릭스 매트릭스 위반
- 일일 페이지 편집 (사용자 화면 책임)
- 결제·배송 정보 표시 (Post-MVP)
- 통계 대시보드 (총 매출·일별 주문 수 등) — Post-MVP
- 주문 알림·이메일 발송

---

## 11. 백엔드 보강 필요 항목

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| **BE-AD1** ✅ | §5.1 상태 카운트 | ~~mock 직접 집계 또는 `?status=X&limit=0` 4번 호출 (08 §11 BE-OU1과 동일 보강)~~ | ✅ **0.1.3 완료** — `GET /admin/orders` 응답에 `counts: {pending,processing,completed,cancelled}` 객체 추가. status 필터 무관하게 baseWhere(deletedAt만)에서 산출 → 칩 라벨에 4종이 항상 표시. 화면 상 RSC fetch 1회로 통합(이전 2회 → 1회). 08 BE-OU1과 같은 PR | ~~하~~ ✅ |
| **BE-AD2** | §5.6 부분 실패 안전망 | start-processing 200 후 export 실패 시 클라이언트가 *"ZIP만 다시 받기"* 다이얼로그로 안내 | 백엔드가 두 단계를 묶어 트랜잭션으로 처리하거나, status 롤백 정책 명시. 현재는 의미상 "처리 시작은 진행" — 별도 보강 불필요 가능 | 하 |
| **BE-AD3** ✅ | §5.8 dailyPages 사진 thumb | snapshot의 `photoSourcePath`(서버 원본)로 직접 next/image. ZIP 경로 변환은 export 단계에서만 | ✅ FE는 `lib/api/admin.ts:adaptDetailFromBackend` → `lib/api/book-preview.ts:adaptDailyPagesFromBackend`에서 boundary 1곳만 정규화(`photoSourcePath` → `imagePath`). 컴포넌트 입장에선 04-book과 동일 모양(`Meal`)이라 admin-daily-pages·lightbox·meal-photo-card 재사용 그대로. API 응답에 thumb URL 별도 필드 도입 시 페이로드 ↑. 현재 패턴 유지 권장 | — |
| **BE-AD4** | §5.6 ZIP 다운로드 진행률 | 응답이 `Content-Length` 포함하면 fetch + ReadableStream으로 진행률 계산 가능. 현재는 *"ZIP 만들고 있어요"* 인디케이터만 | 백엔드 변경 X — 프론트에서 fetch 스트림 진행률 구현 가능 | 하 |
| **BE-AD5** ✅ | `lib/api/client.ts` `apiFetch` 도메인 에러 식별 | ~~비-2xx에서 단순 `Error` throw — `getAdminOrder` 404 분기 등 dead branch~~ | ✅ **0.1.2 완료** — `BusinessError` 정식화 + `apiFetch`가 비-2xx body의 `code`/`detail` 추출 후 throw. `getAdminOrder` try/catch 패턴 도입(`ORDER_NOT_FOUND` → null 매핑). `admin-order-shell.tsx`의 4 곳 `INVALID_STATUS_TRANSITION`·`EXPORT_FAILED` 분기 활성화. 05 BE-E1·06 BE-PF1과 동일 PR | ~~중~~ ✅ |
| **BE-AD6** ✅ | `mockExportOrderZip` 텍스트 Blob | ~~mock이 진짜 ZIP이 아닌 텍스트~~ | ✅ **0.2.0 해소** — mock 일괄 삭제로 자연 해소. backend `archiver` 실 ZIP 스트림 사용 | ~~—~~ ✅ |
| **BE-AD7** ✅ | 시간 포맷 `getUTCHours()` (FE 후속 후보) | ~~SSR(컨테이너 UTC)/CSR hydration mismatch 회피용 — UTC 표시. 사용자에겐 KST가 자연~~ | ✅ **0.2.1 해소** — `Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul' })`로 일괄 교체. `timeZone` 명시로 SSR/CSR hydration 동일 결과 보장. admin-orders-table·admin-order-meta·order-card·order-detail-meta·order-timeline 5개 헬퍼 정정 | ~~하~~ ✅ |
| **BE-AD8** ✅ | mock 시드 mutation 영속화 (dev 환경 한계) | ~~Turbopack RSC worker 격리로 dev 환경에서 mutation이 다음 fetch에 보존되지 않음~~ | ✅ **0.2.0 해소** — frontend mock 일괄 삭제. start-processing/complete은 실 DB mutation + `router.refresh`로 즉시 timeline 갱신, dev/production 차이 없음 | ~~하~~ ✅ |

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| 0.1 | 2026-04-27 | 초안 — `/admin` 주문 테이블(필터·정렬·페이지네이션) + `/admin/orders/{id}` 상세(snapshot 전체·dailyPages 펼침) + **"ZIP 내보내기 & 처리 시작" 원클릭**(start-processing → export 시퀀스, 부분 실패 안전망) + "완료 처리" 분기. 사이드바 의도적 제외(PRD 06 — 운영자 시점 분리) |
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(2라운드 + 핀포인트 2건) 완료 — A1(클릭형 row `<tr role="link">`)·A2(URL.revokeObjectURL 1초 비동기)·B1(mock seed mutation)·B2(`<th scope="col">`)·B3(풀 ID Tooltip)·B4(EmptyAll 보조 링크)·B5(상태 칩 토큰 중립화 — `.diet-order-status-pill` + `.diet-history-order-pill` alias). C2 시간 포맷 hydration mismatch 해소(getUTCHours 통일 + force-dynamic). §11 BE-AD5~AD8 박제. **C1(timeline 즉시 갱신)은 BE-AD8로 dev 한계 인정 + 평가자 안내 박제** — production build 시연 권장 |
| 0.1.2 | 2026-04-28 | **BE-AD5 ✅ 완료** — `apiFetch` 도메인 에러 매핑(05 BE-E1·06 BE-PF1과 일괄). `getAdminOrder`에 try/catch + `ORDER_NOT_FOUND` → null 매핑(mock·실 백엔드 양쪽 정합). `INVALID_STATUS_TRANSITION` 분기 4 곳 활성화 검증. 시니어 A·B 병렬 검증 통과 |
| 0.1.3 | 2026-04-28 | **BE-AD1 ✅ 완료** — `GET /admin/orders` 응답에 `counts: {pending,processing,completed,cancelled}` 객체 추가. 칩 라벨 카운트용 추가 호출 제거(2회 → 1회 fetch). 사용자 시점 BE-OU1과 같은 PR(같은 `OrderStatusCounts` 모양 공유). ADR-0005 영향 없음(snapshot 무관 보강). backend unit 138 통과·frontend tsc·eslint 통과 |
| 0.2.0 | 2026-04-29 | **BE-AD6·BE-AD8 ✅ 해소** — frontend mock dead code 일괄 정리. `lib/mock/admin.ts`(시드 풀·timeline mutation 시뮬) 삭제, `listAdminOrders`/`getAdminOrder`/`startProcessing`/`completeOrder`/`exportOrderZip` 분기 제거 → 실 backend 호출만. ZIP은 backend `archiver` 실 스트림(3MB+ 검증). 평가자 안내 박제 제거(dev/production 차이 없음). BE-AD7은 후속 후보로 박제 유지 |
| 0.2.1 | 2026-04-29 | **BE-AD7 ✅ 해소 + caseId 잔재 정리** — 시간 포맷 5종(admin-orders-table·admin-order-meta·order-card·order-detail-meta·order-timeline)을 `Intl.DateTimeFormat` + `timeZone: 'Asia/Seoul'`로 일괄 교체(KST 표시). mock 토글용으로 박제됐던 `caseId`/`_caseId` 시그니처·Props·searchParams·의미 없는 코멘트 일괄 제거(약 30곳). 미사용 design-asset 2종(guide.png·logo.png) 삭제. backend 변경 0건 |
