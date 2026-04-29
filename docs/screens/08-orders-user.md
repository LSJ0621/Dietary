# 08 — 사용자 주문 목록·상세 (`/orders` · `/orders/{id}`)

- **문서 버전**: 0.2.5
- **연관 PRD**: [05-order.md](../prd/05-order.md) (FR-L2-O01·O04, FR-L2-S01~S04)
- **연관 ERD**: [04-order.md](../erd/04-order.md) (특히 §3 snapshot 노출 정책 — 사용자 시점 cover+summary만)
- **연관 ADR**: [0005-order-snapshot-policy.md](../adr/0005-order-snapshot-policy.md)
- **연관 API**: `GET /orders` (필터·페이지네이션), `GET /orders/{id}`, `PATCH /orders/{id}/cancel`
- **연관 코드**: 신규 — `frontend/src/app/orders/page.tsx` (현 stub 교체), `frontend/src/app/orders/[id]/page.tsx` (현 stub 교체)
- **04-book과의 관계**: 04-book-preview 마지막 페이지의 *"한 권으로 주문하기"* → POST → 본 화면 `/orders/{id}` 도착. 04-book의 *"주문 보러 가기"* → `/orders` 도착. **PRD 05 §5의 `/orders/new` 라우트는 04-book이 단일 흡수**(README §5 결정) — 본 화면은 *"이미 만든 주문"* 만 다룸

---

## 1. 목적

> "지금까지 만든 책 주문이 어디까지 갔는지 확인하고, 접수 단계라면 마음 바꿀 수 있는 곳."

`/orders`는 사용자 시점 주문 목록(상태 필터 가능). `/orders/{id}`는 주문 1건의 박제된 표지·요약 + 상태 진행 상황 + (접수 단계만) 취소 진입점.

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 |
|---|---|
| 사이드바 *"주문 내역"* → `/orders` | 00-layout §3.1 |
| 01-home 케이스 A *"주문 보러 가기"* (미처리 주문 있음) → `/orders` | 01-home §5.A.6.2 |
| 04-book *"먼저 만들고 있는 책이 있어요. 그 책 보러 가기 →"* (미처리 주문 있음 비활성 안내) → `/orders` | 04-book §5.5 |
| 04-book 마지막 페이지 *"한 권으로 주문하기"* → POST → `/orders/{id}` (방금 만든 주문) | 04-book §5.5·§5.6 |
| 직접 URL | — |

### 이탈
| 액션 | 라우트 |
|---|---|
| `/orders`에서 카드 클릭 | `/orders/{id}` |
| `/orders/{id}`에서 *"이 책 펼쳐 보기"* 보조 링크 | `/book-preview?projectId={projectId}&rangeStart=...&rangeEnd=...` (snapshot 구간 그대로) |
| `/orders/{id}` "취소하기" 성공 (pending → cancelled) | `/orders` (취소 토스트 *"주문이 취소됐어요."*) |
| `/orders/{id}` *"같은 책으로 다시 주문"* (completed/cancelled에서 — FR-L2-O04 재주문 허용) | `/book-preview?projectId={projectId}&rangeStart=...&rangeEnd=...` (구간 prefill) |
| 사이드바 메뉴 | 각 라우트 |

---

## 3. 상태 분기

### 3.1 `/orders` (목록)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **List** | 주문 ≥ 1건 | §5 카드 그리드 + 상태 필터 칩 |
| **EmptyAll** | 주문 0건 (`?status` 없이) | *"아직 책으로 만든 주문이 없어요. 책 미리보기에서 한 권 만들어 볼까요?"* + "책 미리보기" CTA |
| **EmptyFiltered** | `?status=X` 필터로 0건 | *"이 상태의 주문이 없어요."* + "전체 보기" 보조 링크 |
| **Loading** | 첫 fetch | skeleton |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

### 3.2 `/orders/{id}` (상세)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Detail** | `GET /orders/{id}` 200 | §5 상세 (표지·요약·상태 timeline + 액션) |
| **OrderNotFound** | 404 `ORDER_NOT_FOUND` | Next.js `notFound()` |
| **Loading** | 첫 fetch | 상세 형태 skeleton |
| **Cancelling** | 취소 진행 중 | 취소 버튼 disabled + 스피너 |
| **CancelInvalid** | 사용자가 직접 URL 진입 후 취소 시도인데 이미 processing 이상 (`409 INVALID_STATUS_TRANSITION`) | 토스트 *"이미 처리가 시작돼서 취소할 수 없어요."* + 상세 새로고침 |

---

## 4. 레이아웃

### 데스크탑 (`/orders` ≥1024px)
v0.2.5 — 책장 카드 그리드 → **쇼핑몰 톤 가로 리스트**. 표지 미노출, 행 전체 클릭, 행 hover 시 배경 미세 변화 + 좌측 4px 강조 바.

```
┌─sidebar─┬──────────────────────────────────────────────────┐
│         │ 주문 내역                                          │
│         │ 모두 N건 (접수 a · 처리 중 b · 완료 c · 취소 d)     │
│         │                                                  │
│         │ [전체] [접수] [처리 중] [완료] [취소]               │
│         │ ┌────────────────────────────────────────────┐   │
│         │ │ 가을의 회복 일지              [완료] 4.25 접수 │   │  ← 행 전체 클릭
│         │ ├────────────────────────────────────────────┤   │
│         │ │ 봄의 시작                  [처리 중] 5.10 접수 │   │
│         │ ├────────────────────────────────────────────┤   │
│         │ │ 여름 다이어트                [접수] 7.20 접수  │   │
│         │ └────────────────────────────────────────────┘   │
│         │                                                  │
│         │           [이전 주문 더 꺼내기]                    │
└─────────┴──────────────────────────────────────────────────┘
```

### 데스크탑 (`/orders/{id}` ≥1024px)
```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │ ← 주문 내역으로                               │
│         │                                              │
│         │ ┌─────────┬──────────────────────────┐       │
│         │ │ 표지     │ 책 제목                    │       │
│         │ │ 4:5     │ 2026.02.01 ~ 2026.04.30   │       │
│         │ │ thumb   │ · 89일 · 42일 기록         │       │
│         │ │         │                            │       │
│         │ │         │ [이 책 펼쳐 보기 →]         │       │
│         │ └─────────┴──────────────────────────┘       │
│         │                                              │
│         │ ┌────────────────────────────────────┐      │
│         │ │ 진행 상황                            │      │
│         │ │ ● 접수 4월 25일 17:33                │      │
│         │ │ ○ 처리 중                            │      │
│         │ │ ○ 완료                               │      │
│         │ └────────────────────────────────────┘      │
│         │                                              │
│         │ ┌────────────────────────────────────┐      │
│         │ │ 요약                                 │      │
│         │ │ 시작 70.0kg → 마지막 65.2kg (-4.8)   │      │
│         │ │ 평균 1850 kcal · 탄 220g · 단 110g … │      │
│         │ └────────────────────────────────────┘      │
│         │                                              │
│         │            [취소하기]                         │
└─────────┴──────────────────────────────────────────────┘
```

### 모바일

`/orders` 목록은 **한 줄 행**(표지 미노출)을 세로로 쌓는다 — 데스크탑 가로 리스트의 모바일 변형. 행 hover 강조 바 패턴은 동일.

`/orders/{id}` 상세는 세로 1열 — 표지 → 메타 → timeline → 요약 → 액션 (sticky 하단).

---

## 5. 컴포넌트 인벤토리

### 5.1 `/orders` 페이지 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| 페이지 제목 (h2) | "주문 내역" | 정적 |
| 모두 카운트 | `모두 ${allTotal}건` (한 줄) | `counts` 4종 합산 |
| 상태별 메타 dots (헤더 보조) | 4종 점 + 라벨 + 카운트 (`접수 a · 처리 중 b · 완료 c · 취소 d`)를 별도 `<ul>`로 노출 — 색만으로 의미 전달 X(00-layout §6.2 색약 대응: 라벨 함께 표기) | `GET /orders` 응답 `counts.{pending,processing,completed,cancelled}` |

### 5.2 상태 필터 칩 (4종 + "전체")
| 칩 | 카운트 | 동작 |
|---|---|---|
| "전체" | total | URL `?status=` 제거 |
| "접수" | pending count | URL `?status=pending` |
| "처리 중" | processing count | URL `?status=processing` |
| "완료" | completed count | URL `?status=completed` |
| "취소" | cancelled count | URL `?status=cancelled` |

색은 00-layout §6.2 4종 그대로. 활성 칩은 굵은 테두리.

### 5.3 주문 행 (`/orders` 가로 리스트)

v0.2.5 — 책장 카드 그리드에서 쇼핑몰 톤 가로 리스트로 변경. 표지는 노출하지 않고, 행 본체 전체가 클릭 영역이며 hover 시 배경 미세 변화 + 좌측 4px 강조 바.

| 영역 | 표시 | 출처 |
|---|---|---|
| 책 제목 | `projectName` | `GET /orders` `items[].projectName` |
| 기간 + 일수 + 권수 | `2026.02.01 ~ 2026.04.30 · N일 · M권` | `rangeStart`·`rangeEnd`·`quantity` |
| 상태 뱃지 | `OrderStatusBadge` 재사용 — 4종(00-layout §6.2) | `status` |
| 접수일 | `2026.4.25 접수` (`year.month.day` KST, `Asia/Seoul` 고정) | `createdAt` |
| 행 본체 클릭 | `/orders/{id}` | stretched-link 그대로 |
| 행 hover | 배경 미세 변화 + 좌측 4px 강조 바(쇼핑몰 톤) | CSS `:hover` |

> 표지(`coverThumbnailPath`) 미노출 — 목록은 "어디까지 갔는지 빠르게 훑기"가 1차 의도라 표지보다 제목·기간·상태·접수일 4축 정보 밀도가 우선이라 판단. 표지는 상세(§5.5)에서 본다.

### 5.4 페이지네이션
03-history *"이전 주문 더 꺼내기"*. `offset += 12`.

### 5.5 `/orders/{id}` 헤더 + 표지·메타
| 영역 | 표시 | 출처 |
|---|---|---|
| ← 주문 내역으로 | `backHref="/orders"`·`backLabel="주문 내역으로"` (history 회상 화면이 같은 컴포넌트를 다른 라벨로 재사용) | — |
| 책 표지 (4:5) | `cover.coverSourcePath` (없으면 `<BookOpen>` placeholder) | API |
| 상태 뱃지 (메타 상단) | `status` 전달 시 `OrderStatusBadge` 노출. history 회상 화면은 미전달해 숨김 | `status` |
| 책 제목 (h2) | `cover.title` | API |
| 기간 | `cover.period` (예: `2026.02.01 ~ 2026.04.30`) | API. **요약 통계(`summary.totalRecordedDays` 등)는 본 메타가 아니라 §5.7 요약 카드에서 노출** |
| 주문 권수 | `${quantity}권` (메타 영역, 기간 줄 아래). history 회상 화면은 `quantity` 미전달해 숨김 | `quantity` (본체 컬럼 — ADR-0007) |
| 접수일 | `${month}월 ${day}일 ${hour}:${minute} 접수` (`Asia/Seoul` KST). `createdAt` 미전달 시 숨김 | `createdAt` |
| "이 책 펼쳐 보기" 보조 링크 | → `/book-preview?projectId={pid}&rangeStart={rs}&rangeEnd={re}` | URL 조립 |
| `headerAction` 슬롯 (옵셔널) | 백 링크 행 오른쪽 끝에 보조 액션 자리. /history/{id}에서 *"이 책 주문하기"* CTA(OrderConfirmDialog 진입) | 호출자 주입 |

### 5.6 진행 상황 timeline
4단계 점 + 라인. 각 점에 도달했으면 채움 + 시각 발화 도달 시각.

| 단계 | 표시 조건 | 발화 시각 |
|---|---|---|
| 접수 (pending) | 항상 도달 | `createdAt` |
| 처리 중 (processing) | `processingAt !== null` | `processingAt` |
| 완료 (completed) | `completedAt !== null` | `completedAt` |

**취소** 케이스: 일반 timeline 대신 별도 *"취소된 주문 — 4월 25일 18:00"* 박스. 박제 카피와 함께 *"이 시점의 책 내용은 그대로 남아있어요. 다시 주문할 수도 있어요."*

### 5.7 요약 카드
| 영역 | 표시 | 출처 |
|---|---|---|
| 시작 → 마지막 체중 + 변화량 | `cover.startWeight`·`endWeight` + `summary.weightChange` | API |
| 평균 칼로리·매크로 | `summary.averageCalories`·`summary.averageMacros.{carbs,protein,fat}` | API |

> **`summary.weightSeries`는 사용자 시점 응답에 없음** — 04-book 미리보기에만 포함. 본 화면은 시계열 없이 평균만.
>
> **산출 불가 시 `null` → "—" 표시** (BE-OU7 ✅) — 거짓 0 fallback 차단.
> - `summary.weightChange === null`: 체중 기록 0건 → "체중 변화" 행 자체를 "—"
> - `summary.averageCalories === null`: 끼니 0건 → "평균 칼로리" 자체를 "—"
> - `summary.averageMacros === null`: 끼니 0건 → "탄/단/지" 행 자체를 "—"
>
> 박제 시점에 결정되며 ADR-0005 에 따라 이후 수정 X. FE는 이미 `=== null` 분기 구현됨(SnapshotSummary 타입).

### 5.8 액션 바 (상태별 분기)
| 상태 | 노출 버튼 |
|---|---|
| pending | "취소하기" (destructive 톤) |
| processing | (액션 없음 — 안내 *"인쇄 준비 중이라 취소할 수 없어요."*) |
| completed | "같은 책으로 다시 주문" (선물용·재인쇄 — FR-L2-O04) → `/book-preview?projectId&rangeStart&rangeEnd` |
| cancelled | "같은 책으로 다시 주문" (재시도) → 동일 |

### 5.9 취소 다이얼로그
*"주문을 취소할까요? 한 번 취소하면 같은 주문은 되돌릴 수 없어요. 같은 책으로 새 주문은 다시 만들 수 있어요."* → `PATCH /orders/{id}/cancel` → `/orders` + 토스트 *"주문이 취소됐어요."*

---

## 6. 표시·입력 데이터 ↔ 출처 매핑

| UI | 출처 | 비고 |
|---|---|---|
| 목록 행 메타 (제목·기간·상태·접수일) | `GET /orders?limit=12&offset=0&status=...` | RSC 1회 + 페이지네이션. **응답에 `counts` 포함**(BE-OU1 ✅). v0.2.5 가로 리스트는 `projectName`/`rangeStart`/`rangeEnd`/`status`/`createdAt` 5필드만 사용 |
| 상태 카운트 | `GET /orders` 응답의 `counts: {pending,processing,completed,cancelled}` (BE-OU1 ✅) | status 필터 무관하게 풀 전체에서 산출. 별도 호출 불필요 |
| 상세 표지·메타·요약 | `GET /orders/{id}` 응답 `cover`·`summary` | API 05-order §3 — 상세 §5.5는 `cover.coverSourcePath` 그대로 사용 |
| 상태 timeline 시각 | `createdAt`·`processingAt`·`completedAt`·`cancelledAt` | 같은 응답 |
| 취소 | `PATCH /orders/{id}/cancel` (본문 없음) | 409 시 토스트 |
| 다시 주문 라우팅 | `cover` 정보로 URL 조립 → 04-book | URL 쿼리 prefill |

---

## 7. 인터랙션

| 인터랙션 | 동작 |
|---|---|
| `/orders` 진입 | RSC fetch + 카드 그리드 렌더 |
| 상태 칩 클릭 | URL `?status=` 갱신 → 재fetch |
| 카드 클릭 | `/orders/{id}` 라우팅 |
| `/orders/{id}` 진입 | RSC fetch (snapshot에서 cover+summary) |
| "이 책 펼쳐 보기" 클릭 | `/book-preview?...` 쿼리 조립 라우팅 |
| "취소하기" 클릭 | 다이얼로그 → `PATCH .../cancel` → 성공 시 `/orders` + 토스트 |
| 취소 실패 409 | 토스트 안내 + 상세 새로고침 (다른 사람이 동시에 처리 시작했을 가능성 안내 — 본 과제는 단일 유저라 비현실이지만 안전망) |
| "같은 책으로 다시 주문" | `/book-preview?projectId&rangeStart&rangeEnd` |
| "이전 주문 더 꺼내기" | offset += 12 |

---

## 8. 반응형

| 폭 | `/orders` | `/orders/{id}` |
|---|---|---|
| ≥1280 | 가로 리스트(전폭, 행 1열) | 표지·메타·timeline·요약·액션 좌측 정렬 (max 720px) |
| 1024-1279 | 가로 리스트(행 1열, 폭 축소) | 동일 |
| 768-1023 | 가로 리스트(행 1열) | 표지+메타 가로 / timeline·요약 세로 |
| 480-767 | 가로 리스트(행 1열, 컴팩트) | 세로 1열 |
| <480 | 가로 리스트(행 1열, 컴팩트) | 세로 1열 + 액션 sticky 하단 |

> v0.2.5 변경 — 책장 카드 그리드(`4열/3열/2열/1열`)에서 가로 리스트로 시각화 변경(§5.3). 모든 폭에서 행 한 줄에 한 주문 = 정보 밀도 우선. 표지는 노출하지 않으므로 폭별 열 수 분기는 의미 없음.

---

## 9. 접근성

- 03-history와 동일한 stretched-link 마크업 (카드 link 첫 자식, 보조 button 마지막)
- 상태 필터 칩은 `<button role="tab">` 또는 단순 `<a>` (URL 쿼리)
- 진행 상황 timeline은 `<ol aria-label="주문 진행 상황">` + 각 단계 `<li>` (도달 단계는 `aria-current="step"`)
- 취소 다이얼로그 두 단계 + ESC + 회복 불가 카피
- 상태 뱃지·timeline 색만으로 의미 전달 X (텍스트 라벨 병기)
- 페이지 헤딩 위계: h1(SiteHeader) / h2(페이지 제목 "주문 내역" 또는 책 제목) / h3(섹션: 진행 상황·요약)

---

## 10. NON-GOAL

- 주문 자체 편집 (snapshot 불변 — ADR-0005)
- 결제·배송 추적 (Post-MVP — 가상 파트너)
- 주문 검색·정렬 UI (createdAt 내림차순 고정)
- 주문 다중 선택·일괄 취소
- 주문에서 직접 책 PDF 다운로드 (관리자 전용 — 09-admin §5.7 ZIP)
- 주문 공유 링크
- 주문 리뷰·별점
- snapshot의 `dailyPages` 펼침 — 사용자 시점은 cover+summary만 (API 05-order §"snapshot 노출 정책")

---

## 11. 백엔드 보강 필요 항목

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| **BE-OU1** ✅ | §5.1 보조 텍스트 상태별 카운트 | ~~mock에서 직접 집계. 백엔드는 `?status=X&limit=0` 4번 호출 또는 별도 `/orders/counts` 엔드포인트 필요~~ | ✅ **0.1.2 완료** — `GET /orders` 응답에 `counts: {pending,processing,completed,cancelled}` 추가. status 필터 무관하게 baseWhere(projectId 필터만 적용)에서 산출 → 칩 라벨에 4종이 항상 표시. 화면 상 RSC fetch 1회로 통합(이전 2회 → 1회). 09 BE-AD1과 같은 PR | ~~하~~ ✅ |
| **BE-OU2** ✅ | ~~§5.3 카드 표지 미니~~ → §5.3 가로 리스트 행 (v0.2.5 노출 제거) | ~~`GET /orders` list item에 cover 정보 없음~~ | ✅ **0.1.2 완료 → v0.2.5 목록 노출 제거** — list item의 `coverThumbnailPath` 평면화 자체는 유지(다른 사용처 대비). 단 v0.2.5 가로 리스트 톤 변경으로 *목록*에서는 더 이상 사용하지 않음. **상세(§5.5)는 `cover.coverSourcePath`를 그대로 사용 중** — 표지 박제 단일 출처는 살아 있음. ADR-0005 불변성 유지(snapshot 가공 X — 추출만) | ~~중~~ ✅ |
| **BE-OU3** | §5.5 "이 책 펼쳐 보기" 라우팅 인자 | `GET /orders/{id}` 응답 `rangeStart`·`rangeEnd`·`projectId`로 URL 조립 가능 — 보강 불필요 | — | — |
| **BE-OU4** | CSS 토큰 admin/orders 분리 (FE 운영 후보) | order-detail-meta·summary·action-bar·empty-filtered·status-filter·timeline 등이 09 admin의 `.diet-admin-*` 클래스 직접 사용 — admin 색·spacing 변경 시 사용자 시점도 영향 | `.diet-orders-*` 중립 클래스 신설 + globals.css 묶음 셀렉터(09 status-badge B5 패턴 답습). status-badge·timeline은 본 사이클에서 추출 정리, 나머지는 후속 PR | 하 |
| **BE-OU5** | `OrdersStatusFilter` ↔ `AdminStatusFilter` DRY (FE 운영 후보) | 두 컴포넌트가 거의 동일 — 칩 라벨·동작 같음. 라벨 분기 prop으로 추출 가능 | `components/orders/status-filter.tsx`로 추출 + `labels` prop으로 사용자/관리자 분기 | 하 |
| **BE-OU6** ✅ | mock seed mutation 영속화 (dev 한계) | ~~Turbopack RSC worker 격리로 dev에서 mutation 보존 X — 취소 후 timeline 즉시 갱신 안 보일 수 있음~~ | ✅ **0.2.0 해소** — frontend mock 일괄 삭제. cancel은 실 DB mutation + `router.refresh`로 즉시 반영, dev/production 차이 없음 | ~~하~~ ✅ |
| **BE-OU7** ✅ | §5.7 요약 카드 산출 불가 표시 | ~~`summary.{weightChange, averageCalories, averageMacros}` 가 number 고정 → 체중 0건/끼니 0건에서도 0 으로 박제. 시연 시 "0kg / 0kcal / 탄 0g" 거짓 정보처럼 노출~~ | ✅ **0.1.3 완료** — 박제 시점에 산출 불가면 null. `weightChange: number \| null`, `averageCalories: number \| null`, `averageMacros: { carbs, protein, fat } \| null`(객체 자체도 nullable). FE는 이미 `=== null` 분기 구현됨(SnapshotSummary 타입). ADR-0005 — 박제 후 수정 X | ~~중~~ ✅ |

> BE-OU2의 평면화는 v0.2.5 가로 리스트 톤 변경으로 *목록*에서는 노출 제거됐지만, 상세(§5.5)와 다른 화면(04-book·06-projects 표지 정책)에서 단일 출처로 살아 있음. BE-OU6은 mock 코드 일괄 삭제로 해소.

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| 0.1 | 2026-04-27 | 초안 — `/orders` 통합 목록(상태 필터 + 카드 그리드) + `/orders/{id}` 상세(표지·timeline·요약·취소·재주문). PRD 05 `/orders/new`는 04-book 단일 흡수(README §5 결정 박제). 04-book §13 BE-B5(stub→정식 화면) 본 명세로 충족 |
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(1라운드 차단력 0 통과) — stub 2장 정식 교체, 09-admin과 컴포넌트 공유(`OrderTimeline`+`OrderStatusBadge`+`OrdersPagination` 추출), `createMockOrder`가 admin 시드 풀에 push해 04-book 주문 확정 회귀 보장. 권장 2건 처리(F1 OrdersPagination 추출·R1 모바일 sticky 액션 바). §11 BE-OU4·OU5·OU6 박제(잔여 권장은 후속 PR) |
| 0.1.2 | 2026-04-28 | **BE-OU1·OU2 ✅ 완료** — `GET /orders` 응답에 `counts: {pending,processing,completed,cancelled}` 객체 + list item에 `coverThumbnailPath` 평면화. 칩 라벨 카운트용 추가 호출 제거(2회 → 1회 fetch). snapshot.cover.coverSourcePath 단일 출처로 카드 표지 N+1 해소. ADR-0005 불변성 유지(snapshot 가공 X — 추출만). 09 BE-AD1과 같은 PR. backend unit 138 통과·frontend tsc·eslint 통과 |
| 0.1.3 | 2026-04-28 | **BE-OU7 ✅ 완료** — `summary.{weightChange, averageCalories, averageMacros}` nullable 처리. 박제 시점에 체중 0건이면 `weightChange: null`, 끼니 0건이면 `averageCalories: null` + `averageMacros: null`. 시연 시 거짓 0 fallback 노출 차단. FE는 기존 `=== null` 분기 그대로(SnapshotSummary 타입 이미 nullable). §5.7 박제 + §11 BE-OU7 추가. backend unit·tsc·frontend tsc 통과 |
| 0.2.0 | 2026-04-29 | **BE-OU6 ✅ 해소** — frontend mock dead code 일괄 정리. `cancelOrder`/`getOrder`/`listOrders` 분기 제거 → 실 backend 호출만 유지. `caseId` 파라미터는 호환 위해 무시 처리 |
| 0.2.4 | 2026-04-29 | **사이드바 *"주문 내역"* 진입점 박제** — 00-layout §3.1 5번째 메뉴 신설로 정식 진입 경로 확보. §2 진입 표 첫 행에 사이드바 행 추가 + 03-history 카드 주문 칩 Post-MVP 행 제거. §5.1 페이지 제목 "주문" → "주문 내역" 통일 + §9 헤딩 위계 카피 동기화 |
| 0.2.5 | 2026-04-29 | **목록 카드 그리드 → 가로 리스트** — `/orders` 화면을 책장 카드 그리드에서 쇼핑몰 톤 가로 리스트로 시각화 변경. 표지 미노출(목록은 제목·기간·상태·접수일 4축 정보 밀도 우선), 행 본체 stretched-link 그대로, 행 hover 시 배경 미세 변화 + 좌측 4px 강조 바 패턴. §4 데스크탑 ASCII·모바일 기술·§5.3 헤딩 "주문 카드 → 주문 행"·§6 매핑 표·§11 BE-OU2 갱신. **상세(`/orders/{id}`)는 변경 없음** — 표지·요약·timeline·취소 그대로. BE-OU2 평면화 자체는 유지(상세는 cover 사용) |
