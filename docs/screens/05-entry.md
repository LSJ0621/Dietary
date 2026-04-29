# 05 — 일일 기록 작성·편집 (`/entries/{date}` · `/projects/{id}/entries/{date}`)

- **문서 버전**: 0.1
- **연관 PRD**: [02-daily-entry.md](../prd/02-daily-entry.md), [01-project.md](../prd/01-project.md) (FR-L1-P06 종료 프로젝트 편집 허용)
- **연관 ERD**: [02-daily-entry.md](../erd/02-daily-entry.md), [03-meal.md](../erd/03-meal.md)
- **연관 API**: `PUT /projects/{projectId}/entries/{date}`, `GET /projects/{projectId}/entries/{date}`, `DELETE /projects/{projectId}/entries/{date}`, `POST /projects/{projectId}/entries/{date}/meals/{slot}/image`, `GET /projects/active`, `GET /projects/{id}`
- **연관 코드**: 신규 — `frontend/src/app/entries/[date]/page.tsx` (활성 진입), `frontend/src/app/projects/[id]/entries/[date]/page.tsx` (종료 진입)
- **02-project와의 관계**: 02-project §5.3 EntryDetailPanel은 **읽기 + 편집·삭제 진입점** 역할. 본 화면이 작성·편집의 단독 책임. **02-project §5.3에서 종료 프로젝트에 적용된 `isReadOnly` 분기는 본 PR에서 해제** — 종료 프로젝트도 편집 진입점이 노출되어야 함 (PRD 02 §5 + FR-L1-P06). ADR-0005 박제 정책상 원본 편집은 기존 주문 snapshot에 영향 없음

---

## 1. 목적

> "오늘(또는 과거 어느 날) 한 번에 몰아쓰는 일기 한 장."

저녁/자기 전 사용자가 그 날의 **끼니 4슬롯 + 체중 + 회고**를 한 화면에서 작성·편집·저장한다. 같은 폼 컴포넌트가 두 라우트(활성·종료)를 모두 책임진다 — URL과 진입 컨텍스트만 다르고 동작은 동일.

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 화면 |
|---|---|
| 홈 *"오늘을 기록하기"* CTA → `/entries/{today}` | 01-home §5.A.2 |
| 홈 *"오늘 기록 이어 쓰기"* (이미 기록 있음) → `/entries/{today}` | 01-home §5.A.2 |
| 내 프로젝트 EmptyDate *"이 날을 채워보기"* → `/entries/{date}` | 02-project §5.3.1 |
| 내 프로젝트 *"편집"* (entry 있음) → `/entries/{date}` | 02-project §5.3 |
| 종료 프로젝트(`/history/{id}`) *"편집"* → `/projects/{id}/entries/{date}` | 02-project §5.3 (isReadOnly 분기 해제 후) |

### 이탈
| 액션 | 라우트 |
|---|---|
| 저장 성공 | 진입 경로로 (활성 → `/project`, 종료 → `/history/{id}`) |
| 취소 | 동일 (referrer 또는 fallback) |
| 삭제 성공 | 동일 |
| 헤더 "← 뒤로" | 동일 |
| 사이드바 메뉴 | 각 라우트 |

> **referrer fallback**: `document.referrer`가 없는 경우(직접 URL 진입 등) 활성은 `/project`, 종료는 `/history/{id}`로.

---

## 3. 상태 분기

| 케이스 | 조건 | 화면 |
|---|---|---|
| **NewEntry** | `GET /entries/{date}` **200 + 본문 `null`** (entry 부재 시 throw 대신 null 반환 — api/02 §3) | 빈 폼 (모든 필드 null) + "저장하기" 버튼만 |
| **EditEntry** | `GET /entries/{date}` 200 + 본문 entry 객체 | 폼 prefill + "저장하기" + "삭제" 버튼 노출 |
| **OutOfRange** | URL `{date}`가 프로젝트 기간 밖 | 진입 차단 — *"이 날은 책 기간 밖이에요."* + "기간 안 날짜로 가기" 보조 링크 |
| **NoActiveProject** | `/entries/{date}` 진입인데 활성 프로젝트 없음 (`GET /projects/active` 200 + null) | *"먼저 새 책을 시작해 주세요."* + `/projects/new` CTA |
| **ProjectNotFound** | `/projects/{id}/entries/{date}` 진입인데 프로젝트 없음 | Next.js `notFound()` |
| **Loading** | 첫 fetch 대기 | RSC 블로킹 await — 별도 `loading.tsx` 미정의(전역 fallback) |
| **Saving** | 저장/삭제 진행 중 | 액션 버튼 disabled + 버튼 라벨 "저장 중..." / "지우는 중..." |
| **Error** | 5xx 또는 네트워크 (PUT/DELETE) | 토스트 안내 + **입력 데이터 보존** (clear 금지). 초기 fetch 실패는 Next.js 전역 `error.tsx` 폴백. 사진 업로드 실패만 인라인 "다시" 버튼 |

---

## 4. 레이아웃

### 데스크탑 (≥1280px)

```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ ← 뒤로  │ 2026 봄 다이어트 · 4월 26일 (일)  │ │
│         │ │         │ 활성 · 새 기록 (또는 편집중)       │ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 끼니 (4슬롯 — 2x2 그리드)                  │ │
│         │ │ ┌──────────┐ ┌──────────┐                │ │
│         │ │ │ 아침      │ │ 점심      │               │ │
│         │ │ │ [사진]    │ │ [사진]    │               │ │
│         │ │ │ 음식명    │ │ 음식명    │               │ │
│         │ │ │ 탄·단·지·칼│ │ 탄·단·지·칼│              │ │
│         │ │ └──────────┘ └──────────┘                │ │
│         │ │ ┌──────────┐ ┌──────────┐                │ │
│         │ │ │ 저녁      │ │ 간식      │               │ │
│         │ │ └──────────┘ └──────────┘                │ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 체중 (kg) │ 회고 (textarea, 글자수)        │ │
│         │ └──────────────────────────────────────────┘ │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ [취소]            [삭제]    [저장하기]      │ │
│         │ └──────────────────────────────────────────┘ │
└─────────┴──────────────────────────────────────────────┘
```

### 모바일 (<768px)

세로 1열. 헤더 → 끼니 4슬롯(세로 스택) → 체중 → 회고 → 액션. 액션 바는 화면 **하단 sticky**.

---

## 5. 컴포넌트 인벤토리

### 5.1 진입 헤더 (얇게)

| 영역 | 표시 | 출처 |
|---|---|---|
| "← 뒤로" 보조 링크 | 정적 | 정적 |
| 책 제목 | 텍스트 | `project.name` |
| 날짜 | `4월 26일 (일)` (`formatMonthDayWithDow`) | URL `{date}` |
| 진행 상태 뱃지 | "활성" (옅은 녹) / "종료" (옅은 회) | `project.status` (00-layout §6.2) |
| 작성 모드 텍스트 | "새 기록" / "편집중" | GET 응답 200/404 |

### 5.2 끼니 슬롯 카드 (4개 동일 모양 · 항상 노출)

| 영역 | 입력 타입 | 검증 |
|---|---|---|
| 슬롯명 라벨 | 정적 — "아침" / "점심" / "저녁" / "간식" | — |
| **사진 업로드** | 드래그 앤 드롭 + 파일 선택. **즉시** `POST /meals/{slot}/image` → 응답 `imagePath` 폼 상태에 저장 | jpg/png/webp ≤10MB. 위반 시 인라인 에러 |
| 사진 미리보기 | 업로드 완료 후 next/image (4:3 비율 카드 안) + "제거" 버튼 (제거하면 imagePath null) | — |
| 음식명 | text input, 1~100자 | 100자 초과 입력 차단 + 인라인 카운터 |
| 탄수화물 (g) | number input, ≥0, 소수 1자리 (step=0.1) | 음수 차단 |
| 단백질 (g) | 동일 | 동일 |
| 지방 (g) | 동일 | 동일 |
| 칼로리 (kcal) | number input, ≥0, 정수 (step=1) | 음수 차단 |
| "이 슬롯 비우기" | 보조 버튼 → 6필드 모두 null로 | 즉시 적용 |

> 각 슬롯 카드는 **모두 비어 있어도 OK**. 저장 시 `meals` 배열에서 빠지고 cascade soft delete (API 02-daily-entry §1 비즈니스 규칙).

### 5.3 체중 + 회고 카드 (1개씩)

| 영역 | 입력 |
|---|---|
| 체중 (kg) | number input, ≥0, 소수 1자리, nullable. placeholder *"예: 65.2"* |
| 회고 | textarea 1~500자, nullable, **고정 4행**(`rows={4}`). placeholder *"오늘 한 줄 남겨볼까요?"* |
| 글자 수 카운터 | `${current} / 500` 회고 우하단. 480자 초과 시 카운터 강조. sr-only `aria-live` 영역에 30자 단위(또는 480자 초과 시 매 변경) 발화 |

### 5.4 액션 바

| 버튼 | 노출 | 동작 |
|---|---|---|
| 취소 | 항상 | referrer 또는 fallback으로 라우팅. **변경 사항 있으면** 확인 다이얼로그 *"적은 내용을 두고 나가시겠어요? 저장하지 않은 내용은 사라져요."* |
| 삭제 | EditEntry만 | 다이얼로그 *"이 날의 기록을 지울까요? 한 번 지우면 되돌릴 수 없어요."* → `DELETE /entries/{date}` → 진입 경로로 |
| 저장하기 | 항상 | 클라이언트 빈 기록 검증 → 사진 업로드 진행 중이면 대기 → `PUT /entries/{date}` → 진입 경로로 `router.push()` + `router.refresh()` (RSC 재실행) |

### 5.5 빈 기록 안내 (Q3 C 채택 — 이중 검증)

- **클라이언트 검증**: 4슬롯 모두 빈 슬롯(6필드 모두 null) + 체중 null + 회고 비어있음 → "저장하기" 버튼 `disabled` + 옆에 인라인 안내 *"한 줄이라도 채워보세요. 모두 비워둔 채로는 남길 수 없어요."*
- **서버 검증**: 클라이언트가 통과시켜도 서버가 422 `EMPTY_ENTRY` 반환 시 **같은 메시지를 토스트**로 (안전망). 입력 데이터는 그대로 보존

---

## 6. 표시·입력 데이터 ↔ 출처 매핑

| UI | 케이스 | 데이터 흐름 |
|---|---|---|
| 헤더 책 제목·기간·status | 모두 | `GET /projects/active` (활성) 또는 `GET /projects/{id}` (종료) |
| 폼 prefill | EditEntry | `GET /entries/{date}` 응답 `{weight, reflection, meals[]}` |
| 끼니 사진 업로드 | 모두 | `POST .../meals/{slot}/image` 응답 `imagePath` → 폼 상태 → 저장 시 `meals[].imagePath`로 PUT |
| 끼니 음식명·매크로 | 모두 | 폼 상태 → `meals[].{slot,foodName,carbs,protein,fat,calories}` |
| 체중 | 모두 | 폼 상태 → `weight` |
| 회고 | 모두 | 폼 상태 → `reflection` |
| 저장 | 모두 | `PUT /entries/{date}` 본문 `{weight, reflection, meals[]}` (멱등 upsert) |
| 삭제 | EditEntry | `DELETE /entries/{date}` |
| OutOfRange 사전 차단 | 모두 | URL `{date}` vs `project.{startDate, endDate}` 클라이언트 비교 |

---

## 7. 인터랙션

| 인터랙션 | 동작 |
|---|---|
| 페이지 진입 | RSC에서 `project` + `entry`(없으면 null) fetch → 폼 컴포넌트에 prefill |
| 사진 선택 (파일 또는 drop) | 즉시 업로드 → 진행 표시(스피너 + 카드 dim) → 완료 시 imagePath 폼 상태에 저장 + 미리보기 노출 |
| 사진 업로드 실패 | 인라인 에러 *"사진 올리기에 실패했어요. 다시 시도해 주세요."* + 재시도 버튼. 사진 외 필드는 입력 가능 유지 |
| 사진 제거 | imagePath null로 폼 상태 — 서버에는 저장 시점에 반영(고아 파일은 Post-MVP 정리) |
| 음식명 입력 | `maxLength=100`로 입력 차단 + 카운터 매 변경마다 표시. **남은 10자 이하(=90자 도달) 시점부터** 카운터 강조 |
| 매크로 음수 | input `min=0` + **onChange 즉시 0 클램프** (입력 즉시) |
| "이 슬롯 비우기" 클릭 | 그 슬롯의 6필드 모두 null로 즉시 |
| 저장 클릭 | ① 클라이언트 빈 기록 검증 → 실패면 disabled 상태(안내) → ② 사진 업로드 진행 중이면 대기 → ③ PUT 호출 → ④ 성공 시 referrer로 라우팅 + revalidatePath |
| 저장 실패 422 | 인라인 메시지(또는 토스트) + 입력 보존. 재시도 가능 |
| 삭제 클릭 | 다이얼로그 → 확인 → DELETE → referrer로 |
| 취소 + 변경 사항 있음 | 확인 다이얼로그. 변경 없으면 즉시 referrer로 |
| 헤더 "← 뒤로" | 취소와 동일 동작 |
| 키보드 Cmd/Ctrl+S | 저장 클릭과 동일 (편의) |

---

## 8. 반응형

| 폭 | 끼니 | 체중·회고 | 액션 바 |
|---|---|---|---|
| ≥1280 | 2x2 그리드 | 가로 분할 (체중 25% / 회고 75%) | 우하단 정적 |
| 1024-1279 | 2x2 폭 축소 | 동일 | 동일 |
| 768-1023 | 2x2 폭 축소 | 세로 스택 | 동일 |
| <768 | **4슬롯 세로 스택** | 세로 스택 | **하단 sticky** + safe-area-inset-bottom |

---

## 9. 접근성

- 모든 input에 `<label>` 연결 (shadcn `<FormLabel>` 사용 시 자동)
- 사진 업로드는 `<input type="file" accept="image/jpeg,image/png,image/webp">` 시맨틱 그대로. 드래그 앤 드롭 영역도 키보드 포커스 진입 가능 + Enter로 파일 선택 트리거
- 끼니 슬롯은 `<section aria-labelledby="slot-{slot}">` 구조
- 저장 disabled 사유는 `aria-describedby`로 인라인 안내 연결
- 삭제 다이얼로그 두 단계 + ESC 닫힘 (shadcn Dialog 위임)
- 회고 글자 수 카운터 `aria-live="polite"`
- `prefers-reduced-motion: reduce` 환경에서 사진 업로드 진행 애니메이션 1ms 단축

---

## 10. NON-GOAL

- **자동 저장(드래프트)** — Q4 결정에 따라 의도적 비대상. 명시적 "저장하기"만
- 끼니 자동 추천·이미지 인식·OCR 매크로 추출
- 음성 입력
- 다중 사진 한 슬롯 (PRD FR-L1-D04 — 사진 1장 고정)
- 끼니 사이 복사·붙여넣기 (예: 어제 점심을 오늘 저녁으로) — Post-MVP
- 끼니 메모 별도 필드 (회고 1개에 흡수)
- 사진 자르기·필터·회전·EXIF 회전 자동 보정
- 끼니 즉시 입력 (PRD §1 *"몰아쓰기"* 정신과 어긋남)
- 칼로리 자동 계산 (탄·단·지로부터)
- 끼니 별 시간 입력 (슬롯이 시간대를 대체)
- 다른 사용자 공유

---

## 11. 백엔드 보강 필요 항목

본 화면이 현재 백엔드 상태에 맞춰 우회/임시 처리한 항목들. (홈 §11 BE-Hxx, 02-project §11 BE-Pxx, 04-book §13 BE-Bxx, 03-history §11 BE-Hist-xx와 동일 규약.)

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| **BE-E1** ✅ | §5.5 빈 기록 안전망 (서버 422 EMPTY_ENTRY 식별) | ~~mock에서만 `MockBusinessError` 클래스로 422 EMPTY_ENTRY를 식별~~ | ✅ **0.1.2 완료** — `lib/api/client.ts`에 `BusinessError` 클래스 정식화 + `apiFetch`가 비-2xx body의 `code`·`message`·extra를 분해해 throw. mock도 동일 클래스 사용으로 호출자(`entry-form-shell.tsx:236`)는 mock·실 백엔드 양쪽에서 `err.code === "EMPTY_ENTRY"` 동일 분기. 06 BE-PF1·09 BE-AD5와 같은 PR로 일괄 처리 | ~~중~~ ✅ |
| **BE-E2** | §7 dirty 가드 + 사진 업로드 고아 파일 (FE/운영 후보) | mock 단계는 사진을 올린 뒤 폼 취소·새로고침 시 고아 파일 정리 X (NON-GOAL §10 Post-MVP) | 백엔드의 미연결 사진 정리 잡 또는 PUT 호출 시 폼 미사용 사진 cleanup. NON-GOAL이라 우선순위 낮음 | 하 |

> BE-E1이 가장 큰 영향 — 본 화면뿐 아니라 04-book의 주문 확정·02-project의 삭제 시나리오 등 **모든 도메인 에러 매핑**의 단일 출입구가 됨. 백엔드 PR 시 한 번에 처리 권장.

### FE 마이너 후속 (BE 무관, 다음 PR 후보)

- `entry-action-bar.tsx`의 `entry-save-hint` 정적 id → `useId()` 통일
- ~~`entry-action-bar.tsx`의 `'use client'` 디렉티브 (hook 미사용이라 불필요)~~ ✅ 처리됨 — 현재 `entry-action-bar.tsx`는 `'use client'` 미선언(서버 컴포넌트로 동작 가능, hook 미사용)
- 폼 안 다이얼로그 portal 외에서 shadcn `<Button type="button">` 명시 (현재 portal 격리로 무해)
- `SiteHeader` SSR 시 빈 `<h1> </h1>` (mount 전 greeting=null 회피 패턴) — SR 트리에 빈 h1 노출. CSR 후 greeting 채워지지만 더 단단한 fallback 검토
- 1라운드에서 `MealSlotInputCard` h2 → h3 강등 부수 효과: 03-history `/history` 페이지의 *"히스토리"* h1 → h2 강등도 본 PR에 포함됨 (회귀 발견 즉시 정리)

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| 0.1 | 2026-04-27 | 초안 — 6개 결정 권장값 채택 (Q1 4슬롯 동시 펼침 / Q2 즉시 업로드 / Q3 클라이언트+서버 이중 검증 / Q4 자동 저장 NON-GOAL / Q5 종료 프로젝트 편집 허용 / Q6 미래 날짜 허용). **02-project §5.3 isReadOnly 분기 해제 동반 명시** (Q5 결정). 활성·종료 두 라우트가 같은 폼 컴포넌트 공유 |
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(2라운드) 통과 — 02-project EntryDetailPanel `isReadOnly` 분기 해제, SiteHeader 두 진입 페이지 추가, EntryFormShell `<form>` 시맨틱화, 모바일 액션 바 sticky, react-day-picker today 셀 SSR/CSR mismatch 픽스(sentinel 1900-01-01 기법), apiFetch FormData 자동 분기, PhotoUploader `<label>` 시맨틱. §11 백엔드 보강 필요 항목 신설 (BE-E1·E2). 03-history `/history` h1 → h2 회귀 정리 |
| 0.1.2 | 2026-04-28 | **BE-E1 ✅ 완료** — `apiFetch` 도메인 에러 매핑(06 BE-PF1·09 BE-AD5와 일괄 처리). `MockBusinessError` → `BusinessError`로 정식화·`lib/api/client.ts` 이동, 비-2xx 응답 body의 `code`·`detail` 분해 후 throw. 호출자 8 파일 import 정리 + re-export 4건 제거 + `getEntry`/`getActiveProject` 등 dead branch 제거(try/catch + 도메인 코드 매핑으로 통일). `app/entries/[date]/page.tsx`·`app/projects/[id]/entries/[date]/page.tsx`의 `.catch(() => null)` 제거(시니어 B 지적 — 모든 에러 swallow 위험). 시니어 A·B 병렬 검증(P0 0건, P1 4건 모두 처리) |
