# 03 — 히스토리 (`/history`)

- **문서 버전**: 0.2.3
- **연관 PRD**: [01-project.md](../prd/01-project.md), [04-browse.md](../prd/04-browse.md), [05-order.md](../prd/05-order.md)
- **연관 API**: `GET /projects?status=completed`
- **연관 코드**: 신규 (`frontend/src/app/history/page.tsx`, `frontend/src/app/history/[id]/page.tsx`)
- **전제 결정**: README §5 D3 — `GET /projects` 응답 각 항목에 `latestOrderStatus: enum \| null` 추가. 카드별 N+1 호출 회피 ✅ v0.2.3 박제 (BE-Hist-1)

---

## 1. 목적

> 사용자 정의 — "**과거에 진행한 프로젝트 목록이 나오는 화면**"

종료된 프로젝트들의 표지를 책장처럼 늘어놓고, 항목을 클릭하면 그 프로젝트의 콘텐츠로 들어가는 진입 허브.

---

## 2. 진입 / 이탈

- **진입**: 사이드바 "히스토리"
- **이탈**:
  - 카드 본체 클릭 → `/history/{projectId}` (콘텐츠 다시 보기)
  - 카드 호버 보조 액션 → `/book-preview?projectId={id}` (책 미리보기)
  - 사이드바 → 다른 화면

> 종료 프로젝트 콘텐츠 화면(`/history/{id}`)은 **02-project.md의 컴포넌트를 종료 프로젝트 ID 경로로 재사용**한다(달력·상세·리스트 동일 구조, 데이터 출처만 `/projects/{id}/*`로 변경).

---

## 3. 상태 분기

| 케이스 | 조건 | 화면 |
|---|------|------|
| **List** | 종료 프로젝트 ≥ 1개 | §5 |
| **Empty** | 종료 프로젝트 0개 | "아직 마무리한 책이 없어요. 한 권을 닫으면 여기 책장에 꽂혀요." (현재 진행 중 프로젝트가 있으면 "내 프로젝트로 가기" 보조 링크) |
| **Loading** | 로딩 중 | 카드 grid skeleton (00-layout §6.4) |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

---

## 4. 레이아웃

### 데스크탑

```
┌─sidebar─┬──────────────────────────────────────────────────┐
│ ...     │ 히스토리                                          │
│         │ 책장에 N권                                        │
│         │                                                  │
│         │ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐                  │
│         │ │표지 │ │표지 │ │표지 │ │표지 │  ← 책장 그리드   │
│         │ │     │ │     │ │     │ │     │   (3~4열)        │
│         │ │이름 │ │이름 │ │이름 │ │이름 │                  │
│         │ │기간 │ │기간 │ │기간 │ │기간 │                  │
│         │ │N일  │ │N일  │ │N일  │ │N일  │                  │
│         │ │주문 │ │     │ │     │ │주문 │  ← latestOrderStatus
│         │ └─────┘ └─────┘ └─────┘ └─────┘                  │
│         │                                                  │
│         │           [이전 책 더 꺼내기]                     │
└─────────┴──────────────────────────────────────────────────┘
```

### 모바일

세로 카드 2열 (UX 리뷰: 가로형은 책장 메타포 깨짐). 표지 비율은 동일 4:5 유지. 가장 좁은 폭(<480px)에서만 1열.

---

## 5. 컴포넌트 인벤토리

### 5.1 페이지 헤더

| 영역 | 표시 | 출처 |
|---|------|------|
| 제목 | "히스토리" | 정적 |
| 보조 텍스트 | `책장에 ${total}권` (책장 메타포) | `GET /projects?status=completed`의 `total` |

### 5.2 프로젝트 카드 (책 한 권 형식)

| 영역 | 표시 | 출처 |
|---|------|------|
| 표지 | `coverImagePath` 이미지 (4:5 비율) — 없으면 00-layout §6.3 placeholder | `coverImagePath` |
| 상태 뱃지 | "종료" (00-layout §6.2 색) | `status` |
| 이름 | 텍스트 | `name` |
| 기간 | `2026.02.01 ~ 2026.04.30 · 89일` (01-home과 동일 단일 포맷) | `startDate`·`endDate`·계산 |
| 주문 상태 칩 (있을 때만) | "책 주문 완료" / "처리 중" / "접수" / "취소됨" — 00-layout §6.2 색 | `latestOrderStatus` (D3 신규, null이면 미노출) |

> 본문 통계(평균 칼로리·체중 변화 등)는 카드에 노출하지 않는다 — PRD 04 §1 "강제 비교 UI 없음" 원칙. 자세한 통계는 책 미리보기 화면에서.

### 5.3 카드 액션 (1차 / 2차)

UX·FE 리뷰 합의: 카드 본체 1차 액션을 **"기록 다시 보기"**로 변경.

| 액션 | 트리거 | 라우트 |
|---|------|------|
| **기록 다시 보기** (1차) | 카드 본체 클릭, Enter | `/history/{id}` |
| **한 권으로 펼쳐 보기** (2차) | 카드 호버 시 페이드 인되는 보조 버튼, Shift+Enter | `/book-preview?projectId={id}` |

> 1차 의도가 "책 한 권을 다시 읽어보는 회상"이고 책 미리보기는 "주문 의도가 있는 사용자만"의 행위라 판단. 콘텐츠 중심 컨셉과 일관.

### 5.4 페이지네이션

- 버튼 라벨: **"이전 책 더 꺼내기"** (책장 메타포)
- 클릭 시 `offset += 12`
- 무한 스크롤은 사용하지 않음 (책장 메타포 + 의도적 멈춤)

---

## 6. 표시 데이터 ↔ 출처 매핑

| UI | 출처 | 비고 |
|----|------|------|
| 카드 정렬 | `endDate` 내림차순 (최근 종료 먼저) | API 정렬 — `GET /projects` "최신순" 의미를 `endDate` 기준으로 명시 (D3 결정 시 같이 박제) |
| 카드 메타 | `GET /projects?status=completed&limit=12` | RSC 1회 호출 |
| 주문 상태 칩 | `GET /projects` 응답의 `latestOrderStatus` | **D3 신규** — 별도 호출 없음 |

---

## 7. 인터랙션

| 인터랙션 | 동작 |
|---|------|
| 카드 본체 클릭 | `/history/{id}` |
| 카드 호버 | 보조 액션 페이드 인, 카드 살짝 들림(`translateY(-2px)`, 200ms) |
| "한 권으로 펼쳐 보기" 클릭 | `/book-preview?projectId={id}` |
| "이전 책 더 꺼내기" 클릭 | 다음 12개 추가 로드 (`offset` 증가). Server Action |
| 키보드 포커스 | Tab으로 카드 이동, Enter = 기록 다시 보기, Shift+Enter = 한 권으로 펼쳐 보기 |

---

## 8. 반응형

| 폭 | 그리드 |
|---|---------|
| ≥1280 | 4열 |
| 1024–1279 | 3열 |
| 768–1023 | 2열 |
| 480–767 | 2열 (카드 폭만 축소) |
| <480 | 1열 (세로 카드 유지) |

---

## 9. 접근성

- 카드는 `<article>`. 표지 이미지 `alt`는 `${name} 표지` (정보 전달).
- 카드 본체 = stretched-link 패턴: 카드 영역에 `<Link>` 한 개를 깔고 (`position:absolute; inset:0`), 호버 보조 액션 `<button>`은 카드 위(`position:relative; z-index:1`)에 띄움. 중첩 인터랙티브 마크업 회피 + 키보드 Tab 순서: 카드 링크 → 보조 버튼.
- 상태 칩은 색 + 텍스트 (색만으로 의미 전달 X).
- "이전 책 더 꺼내기" 버튼 클릭 직후 새로 추가된 카드 영역에 `aria-live="polite"`로 안내(*"3권 더 불러왔어요"*).

---

## 10. NON-GOAL

- 카드 비교 모드 (체크박스로 다중 선택 후 통계 비교) — PRD 04 §1 "강제 비교 UI 없음" 원칙과 충돌
- 카드 정렬/필터 UI (매크로 평균·체중 변화·기간 길이 등) — 임의 지표 진입점
- 즐겨찾기/별점
- 검색바
- 카드 안 미니 차트/통계 — 책 미리보기 진입으로 충분
- SNS 공유
- 무한 스크롤 (책장 메타포)

---

## 11. 백엔드 보강 필요 항목

본 화면이 현재 백엔드 상태에 맞춰 우회/임시 처리한 항목들. 백엔드 보강 시 이 표가 체크리스트가 된다. 보강 후에는 §5·§6의 해당 항목을 단일 호출 경로로 정리하고 본 §11에서 항목을 제거한다. (홈 §11 BE-Hxx, 02-project §11 BE-Pxx, 04-book §13 BE-Bxx와 동일 규약.)

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| ~~BE-Hist-1~~ ✅ | §5.2 카드 주문 칩 (D3) | ~~mock의 `lib/mock/history.ts`가 `STATUS_BY_ID` + `EXTRA_BOOKS`로 분포 부여~~ | **v0.2.3 박제** — `GET /projects` 응답 각 항목에 `latestOrderStatus: enum \| null` 추가(목록 응답에만, 단건 조회는 미포함). 카드별 N+1 회피 — 한 번의 `order.findMany(projectId IN ...)` 일괄 조회. mock의 `STATUS_BY_ID`/`EXTRA_BOOKS` 분포는 백엔드 미연결 환경에서의 검증용으로만 잔존(shouldUseMock dead branch 패턴) | ✅ 완료 |
| ~~BE-Hist-2~~ ✅ | §6 카드 정렬 박제 | ~~mock 한정 클라이언트 정렬(`endDate` 내림차순)~~ | **v0.2.3 박제** — `GET /projects?status=completed`의 정렬을 `endDate desc`로 백엔드 박제. 다른 status(전체/active)는 기존 `createdAt desc` 유지(회귀 영향 최소화). API 01-project §2 응답 명세 갱신 | ✅ 완료 |
| **BE-Hist-3** | §5.4 페이지네이션 응답 모양 | mock에서 `{ total, items[] }` 형태로 반환 (홈·02·04와 동일). 02-project `useState(initial.total)` 갱신 가능하게 setTotal 도입 (1라운드 권장 처리됨) | `GET /projects` 응답이 `{ total, items[] }` 표준 페이지네이션 구조 보장 | 하 |
| **BE-Hist-4** | §6 활성·종료 mock ID 충돌 (FE 운영 후보) | 02-project `MOCK_COMPLETED_PROJECTS` 1건과 04·03 `MOCK_COMPLETED_BOOKS` 6건이 `mock-project-winter-2025` ID 중복. 데이터 동일이라 무해하지만 단일 출처 원칙 위반 | 02-project mock에서 `MOCK_COMPLETED_PROJECTS` 제거 후 `lib/mock/history.ts`로 일원화. 본 항목은 BE 보강이 아닌 FE 정리 후보 — 다음 화면/PR | 하 |
| **BE-Hist-5** | `/history/{id}` 종료 프로젝트 entry 검증 mock 부재 | 현재 `lib/mock/entries.ts`가 활성 프로젝트(2026-02 ~ 2026-04)에만 entry 보유. `mock-project-winter-2025`(2025-11 ~ 2026-01) 기간 entry는 0건 → "종료 + entry 있는 날" 케이스를 화면에서 직접 검증 불가 (코드 레벨로만 OK) | mock에 종료 프로젝트 기간 entry 1~2건 박아두기 (회귀 안전망). 백엔드는 무관 — FE 운영 후보 | 하 |

> **우선순위**: "중"은 사용자 인지에 직접 닿거나 호출 횟수 절감 효과가 큰 항목. "하"는 임시 우회로도 큰 결함이 아닌 항목.

> BE-Hist-1은 [`screens/README.md §5 D3`](./README.md#5-v02에서-확정된-화면-간-결정)와 **같은 결정**의 본 화면 영향. 백엔드 PR은 D3 결정 박제와 함께 처리.

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|------|------|
| 0.1 | 2026-04-26 | 초안 — 책장 메타포 그리드, 카드 비교 UI 배제, 1차 액션은 책 미리보기 |
| 0.2 | 2026-04-26 | UX/FE 리뷰 반영 — **카드 1차 액션 "기록 다시 보기"로 변경**, D3(`latestOrderStatus`) 적용, stretched-link 마크업 패턴 명시, 모바일 세로 2열 유지, 카피 책장 메타포(*"이전 책 더 꺼내기"*·*"책장에 N권"*), Empty 카피 책 메타포 |
| 0.2.2 | 2026-04-26 | 화면 1차 구현 + 시니어 검증(2라운드) 통과 — `/history/{id}`가 02-project ProjectShell 재사용(종료 프로젝트는 EntryDetailPanel 읽기 전용 분기 도입), 카드 DOM 순서 정정(`<Link>` 첫 자식 = Tab 우선), §11 백엔드 보강 필요 항목 신설 (BE-Hist-1~5) |
| 0.2.3 | 2026-04-28 | **BE-Hist-1·2 백엔드 박제** — D3 결정(`latestOrderStatus`) `GET /projects` 응답 각 항목에 추가, status=completed 정렬을 `endDate desc`로 박제. ProjectService.findAll에 `order.findMany(projectId IN ...)` 단일 쿼리로 N+1 회피. API 01-project §2·응답 스키마 동반 갱신. mock 분포(`STATUS_BY_ID`/`EXTRA_BOOKS`)는 백엔드 미연결 환경 검증용으로만 잔존 |
