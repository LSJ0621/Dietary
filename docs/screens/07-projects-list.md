# 07 — 프로젝트 통합 목록 + 상세 redirect (`/projects` · `/projects/{id}`)

- **문서 버전**: 0.1
- **연관 PRD**: [01-project.md §5](../prd/01-project.md)
- **연관 API**: `GET /projects` (필터·페이지네이션)
- **연관 코드**: 신규 — `frontend/src/app/projects/page.tsx`, `frontend/src/app/projects/[id]/page.tsx` (redirect)
- **02·03과의 관계**: 02-project는 *"활성 프로젝트의 콘텐츠"*, 03-history는 *"종료 프로젝트들의 책장"*. 본 화면은 둘을 **한 자리에서 한눈에**(상태 뱃지로 활성·종료 구분) 보고 싶을 때의 진입점. **사이드바 외 화면**(README §1) — 직접 URL 또는 다른 stub에서 진입

---

## 1. 목적

> "활성·종료 가리지 않고 책장 전부를 한눈에."

`/projects`는 활성 1권 + 종료 N권을 통합 카드 그리드로. `/projects/{id}`는 그 책의 *"콘텐츠"* 화면(02-project 또는 03-history)으로 자동 이동시키는 **redirect 라우트** — 사용자가 URL을 직접 손에 쥘 때(공유·북마크) 어디로 가야 할지 모르는 모호함을 제거한다.

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 |
|---|---|
| 직접 URL | — |
| 03-history Empty 상태 *"내 프로젝트로 가기"* 보조 링크 → `/projects` (현재는 `/project`로 가는데 활성도 없을 수 있음 → `/projects` 통합 목록이 더 안전) | 03-history §3 Empty |
| 06-projects-form NewBlocked 카드 *"지금 책 보러 가기"* 의 대안 링크 (선택) | 06 §5.6 |

### 이탈
| 액션 | 라우트 |
|---|---|
| 활성 카드 클릭 | `/project` |
| 종료 카드 클릭 | `/history/{id}` |
| 카드 호버 *"편집"* | `/projects/{id}/edit` |
| "새 책 시작" CTA | `/projects/new` |
| 사이드바 메뉴 | 각 라우트 |

---

## 3. 상태 분기

### 3.1 `/projects` (목록)

| 케이스 | 조건 | 화면 |
|---|---|---|
| **List** | 프로젝트 ≥ 1개 (활성 또는 종료) | §5 통합 카드 그리드 |
| **Empty** | 프로젝트 0개 | *"아직 책장에 꽂아둔 책이 없어요. 첫 책을 시작해 볼까요?"* + "새 책 시작" CTA |
| **Loading** | 첫 fetch 대기 | 카드 grid skeleton |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

### 3.2 `/projects/{id}` (redirect)

| 케이스 | 조건 | 동작 |
|---|---|---|
| **활성** | `GET /projects/{id}` `status === "active"` | RSC `redirect("/project")` (Next.js `redirect` from `next/navigation`) |
| **종료** | `status === "completed"` | RSC `redirect(`/history/${id}`)` |
| **404** | `PROJECT_NOT_FOUND` | Next.js `notFound()` |

> **본 라우트는 화면이 아니다** — RSC가 fetch 후 즉시 redirect만 수행. 명세 §4·§5·§7·§8·§9는 §3.2 한정 무관.

---

## 4. 레이아웃 (`/projects` 한정 — 데스크탑)

03-history와 동일한 책장 그리드. **차이점**: 활성 1권이 항상 첫 카드 자리에 *"진행 중"* 뱃지로 강조.

```
┌─sidebar─┬──────────────────────────────────────────────┐
│         │ (헤더 — 공통)                                 │
│         │                                              │
│         │ 책장                                         │
│         │ 모두 N권 (진행 중 1권 · 닫힌 책 N-1권)         │
│         │                                              │
│         │            [+ 새 책 시작]                    │
│         │                                              │
│         │ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐              │
│         │ │진행중│ │종료 │ │종료 │ │종료 │              │
│         │ │표지 │ │표지 │ │표지 │ │표지 │              │
│         │ │이름 │ │이름 │ │이름 │ │이름 │              │
│         │ │기간 │ │기간 │ │기간 │ │기간 │              │
│         │ └─────┘ └─────┘ └─────┘ └─────┘              │
│         │                                              │
│         │           [이전 책 더 꺼내기]                  │
└─────────┴──────────────────────────────────────────────┘
```

---

## 5. 컴포넌트 인벤토리 (`/projects`)

### 5.1 페이지 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| 페이지 제목 (h2) | "책장" | 정적 |
| 보조 텍스트 | `모두 ${total}권 (진행 중 ${activeCount}권 · 닫힌 책 ${completedCount}권)` 0/1/N 분기 | 클라이언트 집계 |
| "+ 새 책 시작" CTA | 우상단 보조 버튼 → `/projects/new` | — |

### 5.2 프로젝트 카드 (활성·종료 통합)
03-history `CompletedProjectCard`와 동일한 stretched-link 패턴. **차이점**:

| 영역 | 표시 | 출처 |
|---|---|---|
| 표지 (4:5) | `coverImagePath` 또는 placeholder | `project.coverImagePath` |
| **상태 뱃지** | "진행 중" (옅은 녹) / "종료" (옅은 회) — 00-layout §6.2 | `project.status` |
| 이름 | 텍스트 | `project.name` |
| 기간 | `2026.02.01 ~ 2026.04.30 · 89일` | 단일 포맷 |
| 카드 본체 클릭 (1차 액션) | 활성 → `/project` / 종료 → `/history/{id}` | 라우팅 분기 |
| 호버 보조 *"편집"* (2차 액션) | `/projects/{id}/edit` | 06 진입 |

### 5.3 페이지네이션
03-history와 동일 — *"이전 책 더 꺼내기"* 버튼, `offset += 12`. 백엔드 응답 순서를 그대로 사용 — 클라이언트 정렬·끌어올림 없음 (정렬 진실 단일화).

### 5.4 카드 정렬

**현 동작 (백엔드 정렬 SoT)**: `GET /projects` 호출(쿼리 없음·전체)은 `createdAt desc` 한 키로 정렬됨 (`backend/src/project/project.service.ts:findAll` — `status === 'completed'` 필터일 때만 `endDate desc`로 분기, 그 외는 `createdAt desc`). 즉 §5.2의 "통합 카드"는 **생성 시각 내림차순**으로 노출되며, 활성 카드를 첫 자리로 강제 노출하는 백엔드 sort 옵션은 현재 없다 — §11 BE-PL1으로 박제.

> v0.1 초안의 *"1차 활성 먼저 / 2차 endDate desc + 클라이언트 끌어올림"* 정책은 채택되지 않았다 (정렬 진실을 백엔드에 단일화하는 결정 — `frontend/src/lib/api/projects-list.ts:1-8`의 주석 참조).

---

## 6. 표시·입력 데이터 ↔ 출처 매핑 (`/projects`)

| UI | 출처 | 비고 |
|---|---|---|
| 카드 메타 | `GET /projects?limit=12&offset=0` (status 필터 없음 — 전체) | RSC 1회 |
| 보조 텍스트 카운트 (`activeCount`/`completedCount`) | `GET /projects?status=active&limit=1`·`GET /projects?status=completed&limit=1` 두 호출 (`total`만 사용, items 미사용) | 카드 메타와 함께 **총 3 호출 병렬** (`Promise.all`). §5.1 보조 텍스트 0/1/N 분기에 사용. 백엔드 응답이 `{ total, items }` 만 반환하기 때문에 status별 합계는 별도 호출 필요 — `frontend/src/lib/api/projects-list.ts:listAllProjects` |
| 활성 vs 종료 분기 | `project.status` | 카드 클릭 라우팅 분기에 사용 |
| 추가 로드 | `GET /projects?limit=12&offset=12` 등 (3 호출 병렬 동일 패턴) | "이전 책 더 꺼내기" 클라이언트 핸들러 |

---

## 7. 인터랙션 (`/projects`)

| 인터랙션 | 동작 |
|---|---|
| 카드 본체 클릭 | 활성 → `/project` / 종료 → `/history/{id}` |
| 카드 호버 *"편집"* | `/projects/{id}/edit` |
| "새 책 시작" 클릭 | `/projects/new` |
| "이전 책 더 꺼내기" | offset += 12, aria-live 안내 *"N권 더 불러왔어요"* |
| 키보드 Tab | 카드 링크 → 보조 button (03-history 패턴 동일) |

---

## 8. 반응형 (`/projects` — 03-history와 동일)

| 폭 | 그리드 |
|---|---|
| ≥1280 | 4열 |
| 1024-1279 | 3열 |
| 768-1023 | 2열 |
| 480-767 | 2열 (카드 폭 축소) |
| <480 | 1열 |

---

## 9. 접근성

- 03-history §9 동일 (stretched-link, `<article>`, alt fallback `${name} 표지`, 색+텍스트 이중 신호)
- 페이지 헤딩 위계: h1(SiteHeader) / h2(페이지 제목 "책장") / h2(카드별 책 이름 — 03-history와 같은 형제 관계)

---

## 10. NON-GOAL

- 카드 비교 모드·다중 선택 — 03-history와 동일 (PRD 04 §1 *"강제 비교 UI 없음"*)
- 정렬·필터 UI (활성/종료만, 매크로 평균·체중 변화 같은 임의 지표 정렬 X)
- 즐겨찾기·별점·검색바·SNS 공유·무한 스크롤 (모두 03-history NON-GOAL과 동일)
- 카드 안 미니 차트·통계
- "내 프로젝트"라는 사이드바 메뉴 추가 — 의도적 사이드바 외 화면 (4메뉴 평면 구조 유지)

---

## 11. 백엔드 보강 필요 항목

현재 발견된 항목 없음 — `GET /projects`가 status 미필터 시 전체 반환 + status 필드 포함 → 클라이언트 분기 가능.

| ID | 화면 영역 | 현재 임시 대응 | 보강 후 동작 | 우선순위 |
|----|----------|--------------|------------|--------|
| **BE-PL1** | §5.4 카드 정렬 — 활성 first | 클라이언트에서 `status === "active"`인 항목을 첫 자리로 끌어올림 | `GET /projects`에 `sort=active-first`(또는 기본 정책 박제) 옵션. 백엔드 정렬로 위임해 페이지네이션 안전 | 하 |
| **BE-PL2** | CSS 토큰 03-history 종속 누수 (FE 운영 후보) | `project-card`·`projects-shell`이 `.diet-history-*` 클래스 광범위 사용 — 03 토큰 변경 시 07 영향. 09→08의 `diet-order-status-badge` alias 패턴 적용 권장 (※ v0.2.4 03-history 카드 주문 칩 폐기로 history 측 alias는 잔여물 정리 사이클에서 함께 제거) | 하 |
| **BE-PL3** | 카드 헤딩 위계 (FE 운영 후보) | 셸 h2("책장") + 카드 h2(이름) 병렬 — 03-history와 같은 패턴. 두 화면 동시 정정해 카드를 h3로 격하 권장 (단, 03 통과 시 묵인된 결정 답습이라 본 사이클은 미수정) | 하 |
| **BE-PL4** ✅ | mock 페이지 간 mutation 영속화 (dev 한계) | ~~Turbopack RSC worker 격리~~ | ✅ **0.2.0 해소** — frontend mock 일괄 삭제. mutation은 실 DB 영속 → dev/production 차이 없음 | ~~하~~ ✅ |

> **redirect 정책 안전성** (FE 잘 된 점): try/catch가 `getProject()`만 좁게 감싸 `redirect()`의 `NEXT_REDIRECT` 에러는 catch 밖에서 정상 throw → RSC 프레임워크로 전파 → 무한 루프 회피. notFound도 동일 패턴.

---

## 12. 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| 0.1 | 2026-04-27 | 초안 — `/projects` 통합 목록(활성 first + 종료 endDate desc) + `/projects/{id}` redirect 라우트(활성→`/project`, 종료→`/history/{id}`). 사이드바 외 화면 (4메뉴 평면 구조 유지) |
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(1라운드 차단력 0 통과) — Empty h1→h2 페이지 위계 정정 후 §11 박제. `getMergedHistory` export로 06 archive 자연 활용. force-dynamic + try/catch로 redirect 정책 안전 |
| 0.2.0 | 2026-04-29 | **BE-PL4 ✅ 해소** — frontend mock dead code 일괄 정리. `listAllProjects`는 백엔드 3 호출(items + active count + completed count) 그대로 유지. `caseId` 파라미터는 호환 위해 무시 처리 |
