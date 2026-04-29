# 06 — 프로젝트 생성·편집 (`/projects/new` · `/projects/{id}/edit`)

- **문서 버전**: 0.1
- **연관 PRD**: [01-project.md](../prd/01-project.md) (FR-L1-P01·P02·P04·P07·P08), [99-post-mvp.md §2.1·§2.2](../prd/99-post-mvp.md) — *"v0.2.x에서 채택, 컷 해제"*
- **연관 ERD**: [01-project.md](../erd/01-project.md) (특히 §4.2 기간 축소 검증, §6 단방향 상태 전이)
- **연관 API**: `POST /projects`, `PATCH /projects/{id}`, `PATCH /projects/{id}/close`, `POST /projects/cover-image`, `GET /projects/{id}` (편집 prefill)
- **연관 코드**: 신규 — `frontend/src/app/projects/new/page.tsx`, `frontend/src/app/projects/[id]/edit/page.tsx`
- **05-entry와의 관계**: 05-entry의 `<form>` 시맨틱·dirty 가드·즉시 업로드 패턴을 그대로 답습. 사진은 끼니가 아닌 **표지 1장**(4:5 비율)이라는 점만 다름

---

## 1. 목적

> "새 책을 시작하거나, 펼쳐둔 책의 표지·이름·기간을 손보는 단일 폼."

생성·편집 두 라우트가 같은 폼 컴포넌트를 공유한다. 모드(`mode: "new" | "edit"`)에 따라 ① 페이지 제목 ② 액션 바 구성 ③ 종료 버튼 노출 여부만 달라짐.

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 화면 |
|---|---|
| 01-home 케이스 B/C *"새 책 시작하기"* CTA → `/projects/new` | 01-home §5.B·§5.C |
| 02-project 요약 헤더 *"프로젝트 편집"* → `/projects/{activeId}/edit` | 02-project §5.1 |
| 07-projects-list 카드 호버 *"편집"* → `/projects/{id}/edit` | 07-projects-list §5.2 |
| 직접 URL | — |

### 이탈
| 액션 | 라우트 |
|---|---|
| 생성 성공 | `/` (활성으로 시작 → 홈 케이스 A) |
| 편집 성공(활성) | `/project` |
| 편집 성공(종료) | `/history/{id}` |
| 수동 종료(`PATCH .../close`) 성공 | `/` (홈 케이스 B로 자연 전환) |
| 취소 | referrer 또는 fallback (활성 → `/project`, 종료 → `/history/{id}`, 신규 → `/`) |

---

## 3. 상태 분기

| 케이스 | 조건 | 화면 |
|---|---|---|
| **New** | `/projects/new` + 활성 프로젝트 없음 | 빈 폼 + "시작하기" 버튼 |
| **NewBlocked** | `/projects/new` 진입인데 활성 프로젝트 이미 있음 (POST 시 `409 ACTIVE_PROJECT_ALREADY_EXISTS`) | 진입 차단 — *"이미 펼쳐둔 책이 있어요. 한 번에 한 권만 쓸 수 있어요."* + "지금 책 보러 가기"(`/project`) + "지금 책 닫기"(다이얼로그 → `PATCH .../close`) |
| **Edit** | `/projects/{id}/edit` + `GET /projects/{id}` 200 | 폼 prefill + "저장하기" + (활성만) "책 닫기" + (모두) 표지 교체 |
| **EditNotFound** | `/projects/{id}/edit` + 404 `PROJECT_NOT_FOUND` | Next.js `notFound()` |
| **Loading** | 첫 fetch 대기 | 폼 형태 skeleton |
| **Saving** | 저장·종료·표지 업로드 진행 중 | 액션 버튼 disabled + 스피너 |
| **Error** | 5xx · 네트워크 · `RANGE_SHRINK_ORPHANS_RECORDS`(422) | 다이얼로그(확인) + 인라인 메시지(필드별) + 토스트(전역). 입력 데이터 보존 |

---

## 4. 레이아웃

### 데스크탑 (≥1024px)
폭 600px 중앙 정렬 단일 열. 표지(상단) → 이름 → 기간 → 액션. 폼이 짧으니 한 화면에 다 들어감.

```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │            ┌────────────────────┐            │
│         │            │ ← 뒤로              │            │
│         │            │ 새 책 시작 / 책 편집 │            │
│         │            ├────────────────────┤            │
│         │            │ [표지 4:5 업로더]    │            │
│         │            │  드래그앤드롭 또는   │            │
│         │            │  파일 선택           │            │
│         │            │  + 미리보기 + 제거   │            │
│         │            ├────────────────────┤            │
│         │            │ 책 이름             │            │
│         │            │ [text input]       │            │
│         │            ├────────────────────┤            │
│         │            │ 기간                │            │
│         │            │ [start] ~ [end]    │            │
│         │            ├────────────────────┤            │
│         │            │ [취소]  [책 닫기]   │            │
│         │            │             [저장]  │            │
│         │            └────────────────────┘            │
└─────────┴──────────────────────────────────────────────┘
```

### 모바일 (<768px)
풀폭 1열. 액션 바 하단 sticky (05-entry §8 패턴).

---

## 5. 컴포넌트 인벤토리

### 5.1 진입 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| ← 뒤로 | 보조 링크 | 정적 |
| 페이지 제목 (h2) | "새 책 시작" / "책 편집" | mode |
| 모드 뱃지 | 편집일 때 "활성" / "종료" | `project.status` |

### 5.2 표지 업로드 카드 (`<CoverUploader />`)
05-entry `PhotoUploader`와 동일 패턴, **비율만 4:5**:

| 영역 | 입력 | 검증 |
|---|---|---|
| 드래그앤드롭 + 파일 선택 | 즉시 `POST /projects/cover-image` → 응답 `coverImagePath` 폼 상태에 저장 | jpg/png/webp ≤10MB. 위반 시 인라인 에러 |
| 사진 미리보기 (4:5) | next/image + "제거" 버튼 (제거하면 `coverImagePath = null`) | — |
| placeholder | 미업로드 상태에서 *"표지를 골라 주세요. 책의 첫 인상이 되어요."* (선택 입력 강조) | — |

### 5.3 이름 (필수)
| 입력 | 검증 |
|---|---|
| text input, 1~50자 | 50자 초과 입력 차단 + 카운터 `0/50` ~ `N/50` |

placeholder: *"예: 2026 봄 다이어트"*

### 5.4 기간 (필수)
| 입력 | 검증 |
|---|---|
| 시작일 — date input | 유효 날짜 |
| 종료일 — date input, ≥ 시작일 | `endDate < startDate` 차단 (`INVALID_DATE_RANGE` 안전망) |

**편집 모드 + 기간 축소** 시 1차 PATCH는 `422 RANGE_SHRINK_ORPHANS_RECORDS` + `affectedEntryCount`/`affectedDates` 응답. 프론트는 즉시 `ConfirmShrinkDeletesDialog`를 자동 오픈해 첫 5개 날짜를 칩으로 미리보기하고 6개 이상이면 "외 N개" suffix를 붙인다. 사용자가 [지우고 줄이기]를 누르면 같은 본문에 `confirmShrinkDeletes: true`를 실어 재호출 → 200. [취소] 시 폼 그대로 유지하고 인라인 메시지(*"이 기간으로 줄이면 기록 N개가 함께 삭제돼요. 저장하면 한 번 더 확인할게요."*)만 남긴다. 사용자가 기간을 다시 변경하면 인라인 메시지 즉시 사라짐.

### 5.5 액션 바
| 버튼 | 노출 | 동작 |
|---|---|---|
| 취소 | 항상 | referrer로. 변경 사항 있으면 dirty 가드 다이얼로그 (05-entry §5.4와 동일 카피) |
| **책 닫기** (수동 종료) | Edit 모드 + `status === "active"`만 | 다이얼로그 *"이 책을 닫으시겠어요? 닫은 후에도 기록은 그대로 남고 편집할 수 있어요. 다만 새 책은 따로 시작해야 해요."* → `PATCH .../close` → 성공 시 `/`로. 활성 1개 제약 해제 |
| 시작하기 (New) / 저장하기 (Edit) | 항상 | 클라이언트 검증 → 사진 업로드 진행 중이면 대기 → `POST /projects` 또는 `PATCH /projects/{id}` → 성공 시 §2 이탈 라우트 |

### 5.6 NewBlocked 분기 카드 (5.1·5.2·5.3·5.4·5.5 비노출)
```
┌────────────────────────────────────┐
│ 이미 펼쳐둔 책이 있어요.            │
│ 한 번에 한 권만 쓸 수 있어요.       │
│                                    │
│  [지금 책 보러 가기] [지금 책 닫기] │
└────────────────────────────────────┘
```
- 1차 "지금 책 보러 가기" → `/project`
- 2차 "지금 책 닫기" → 책 닫기 다이얼로그 (위 §5.5와 동일) → 성공 시 `/projects/new` 다시 진입 가능 상태

---

## 6. 표시·입력 데이터 ↔ 출처 매핑

| UI | 모드 | 데이터 흐름 |
|---|---|---|
| 폼 prefill | Edit | `GET /projects/{id}` → `{name, startDate, endDate, coverImagePath, status}` |
| 표지 업로드 | 모두 | `POST /projects/cover-image` 응답 `coverImagePath` → 폼 상태 → 저장 시 본문에 포함 |
| 이름·기간 | 모두 | 폼 상태 → 저장 시 본문 |
| 저장 (New) | New | `POST /projects` 본문 `{name, startDate, endDate, coverImagePath?}` |
| 저장 (Edit) | Edit | `PATCH /projects/{id}` 본문 (변경된 필드만 — 또는 전체 — 백엔드가 PartialType) |
| 책 닫기 | Edit + 활성 | `PATCH /projects/{id}/close` (본문 없음) |
| NewBlocked 진입 판정 | New | `GET /projects/active` 200이면 NewBlocked. 또는 `POST /projects` 시 409 응답 받아 사후 분기 |
| 기간 축소 시 기록 함께 삭제 | Edit | `PATCH /projects/{id}` 422 응답의 `affectedEntryCount`(number) / `affectedDates`(string[]). 사용자 확인 후 본문 `confirmShrinkDeletes: true`로 재호출 |

---

## 7. 인터랙션

| 인터랙션 | 동작 |
|---|---|
| 페이지 진입 (Edit) | RSC에서 `getProject(id)` → 폼 컴포넌트에 prefill |
| 페이지 진입 (New) | RSC에서 `getActiveProject()` 시도 → 200이면 NewBlocked, 404면 New 빈 폼 |
| 표지 선택 | 즉시 업로드 → 진행 표시 → 완료 시 `coverImagePath` 폼 상태 저장 + 미리보기 |
| 표지 제거 | `coverImagePath = null` (서버는 저장 시점에 반영) |
| 이름 50자 초과 | 입력 차단 + 카운터 강조 |
| 기간 input 변경 | onChange dirty 마킹. `endDate < startDate` 즉시 인라인 메시지 |
| 저장 클릭 | 사진 업로드 진행 중이면 대기 → POST 또는 PATCH → 성공 라우팅 + `revalidatePath` |
| 저장 실패 422 (`RANGE_SHRINK_ORPHANS_RECORDS`) | `ConfirmShrinkDeletesDialog` 자동 오픈 + 인라인 메시지(취소 시 잔존) |
| 저장 실패 409 (`ACTIVE_PROJECT_ALREADY_EXISTS`) | NewBlocked 카드로 전환 |
| 책 닫기 클릭 | 다이얼로그 → `PATCH .../close` → `/`로 |
| 취소 + 변경 있음 | 확인 다이얼로그 |
| 키보드 Cmd/Ctrl+S | 저장 동일 |

---

## 8. 반응형

| 폭 | 레이아웃 | 액션 바 |
|---|---|---|
| ≥1024 | 600px 중앙 | 우하단 정적 |
| 768-1023 | 폭 축소 (max 600px) | 우하단 정적 |
| <768 | 풀폭 1열 | **하단 sticky** + safe-area-inset-bottom |

---

## 9. 접근성

- 모든 input에 `<label htmlFor>` 연결 (`useId()`로 ID 발급. `frontend.md §5` — RHF 미도입, useState 기반 단일 셸)
- 표지 업로더는 05-entry PhotoUploader와 동일한 `<label htmlFor>` 시맨틱 패턴
- 페이지 헤딩 위계: h1(SiteHeader 인사말) / h2(페이지 제목 "새 책 시작" 또는 "책 편집") / h3(섹션 라벨 "표지" / "이름" / "기간")
- 책 닫기 다이얼로그 두 단계 + ESC
- 기간 축소 안전망 메시지 `aria-live="polite"`
- `prefers-reduced-motion: reduce` 시 업로드 진행 애니메이션 1ms

---

## 10. NON-GOAL

- 자동 저장(드래프트) — 명시적 저장만 (05-entry §10과 동일 정책)
- 표지 자르기·필터·회전·EXIF 자동 보정
- 다중 표지 (한 책 1장 — FR-L1-P07 *"한 시점의 표지가 책에 함께 담김"*)
- 책 이름 추천·자동 생성
- 기간 prefill (시작일 = 오늘 같은 자동 채움) — 사용자가 의도적으로 입력
- 책 복제 (다른 책으로부터 시작) — Post-MVP
- 책 닫기 시 *"X일치 기록이 묶입니다"* 같은 통계 노출 — 04-book의 책임
- 활성 1개 제약 우회 (예: 진행 중 새 책 미리 만들기 큐) — Post-MVP
- 시작일이 오늘보다 미래여도 OK (PRD에 미래 시작 금지 규정 없음)

---

## 11. 백엔드 보강 필요 항목

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| **BE-PF1** ✅ | §5.4 기간 축소 안전망 (422 detail 운반) | ~~`apiFetch`가 비-2xx에서 단순 throw — `minimumRange` UI 안전망이 dead branch~~ | ✅ **0.1.2 완료** — `apiFetch`가 envelope 표준 4 필드(`statusCode`/`error`/`message`/`code`) 외 나머지를 `detail`로 추출 → `BusinessError.detail.affectedEntryCount`/`detail.affectedDates` 운반. 백엔드 envelope spread 정합 확인(`docs/api/01-project.md` 422 응답과 일치). `project-form-shell.tsx:271-279` 인라인 안전망·자동 보정 버튼 동작. 05 BE-E1·09 BE-AD5와 동일 PR | ~~중~~ ✅ |
| **BE-PF2** ✅ | mock 페이지 간 mutation 영속화 (dev 한계) | ~~globalThis 싱글턴 + force-dynamic 패턴이지만 Turbopack RSC worker 격리로 같은 worker 안에서만 동작~~ | ✅ **0.2.0 해소** — 백엔드 단일 진실 전환으로 `lib/mock/`·`shouldUseMock` 분기 일괄 삭제. mutation은 실 DB에 영속, RSC `force-dynamic` + `router.refresh`로 모든 화면에 즉시 반영. dev/production 차이 없음 | ~~하~~ ✅ |

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| 0.1 | 2026-04-27 | 초안 — `/projects/new`+`/projects/{id}/edit` 단일 폼 명세. PRD 99 §2.1(편집 컷)·§2.2(표지 컷) 본 명세에서 채택해 컷 해제. NewBlocked 분기 + 기간 축소 안전망 + 책 닫기(수동 종료) 다이얼로그 + 표지 4:5 즉시 업로드 |
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(2라운드 통과) — `getActiveProjectMock()` getter 통일(book-preview·admin 회귀 차단), 닫힌 책 history archive(BE-PF2 한계 인지), 사후 NewBlocked 활성 ID `getActiveProject()` fetch, 이름 카운터 헤딩 옆 분리, 표지 fail 라벨 *"다시 시도"* + nowrap, CoverUploader name prop alt 동적, CloseProjectDialog Button type 명시. §11 BE-PF1·PF2 박제 |
| 0.1.2 | 2026-04-28 | **BE-PF1 ✅ 완료** — `apiFetch` 도메인 에러 매핑(05 BE-E1·09 BE-AD5와 일괄). `BusinessError.detail`로 `minimumRange` 운반 정합. `getActiveProject`·`getEntry`(api/project.ts)의 dead `if (res.status === 404) return null` 제거 → try/catch + `NO_ACTIVE_PROJECT`/`ENTRY_NOT_FOUND` 매핑으로 NoActive·EmptyDate 분기 보존. `mockUploadCoverImage` `UPLOAD_FAILED` → 백엔드 enum 정합 위해 `HTTP_ERROR`로 정렬(호출자 code 분기 X). 시니어 A·B 병렬 검증 통과 |
| 0.2.0 | 2026-04-29 | **BE-PF2 ✅ 해소** — frontend mock dead code 일괄 정리. `lib/mock/` 13 파일 + `shouldUseMock` 분기 17건 + `NEXT_PUBLIC_USE_MOCK` env 삭제. mutation 영속화는 실 DB로 본질적 해소(dev/production 차이 없음). `caseId` 시그니처는 호환 위해 유지(파라미터 무시) |
| 0.2 | 2026-04-29 | 기간 축소 정책 변경 — 거부 → 확인 후 함께 삭제. `confirmShrinkDeletes` 플래그 + 422 응답 detail이 `affectedEntryCount`/`affectedDates`로 변경. 자동 보정 버튼 제거. |
