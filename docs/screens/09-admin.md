# 09 — 관리자 (`/admin` 대시보드 · `/admin/orders` 테이블 · `/admin/orders/{id}` 상세)

- **문서 버전**: 0.5
- **연관 PRD**: [06-admin.md](../prd/06-admin.md), [07-export.md](../prd/07-export.md) (Lv3 핵심 산출물)
- **연관 ERD**: [04-order.md](../erd/04-order.md) (특히 §3 snapshot 전체 노출 — 관리자 시점, §5.2 상태 전이 매트릭스)
- **연관 ADR**: [0005-order-snapshot-policy.md](../adr/0005-order-snapshot-policy.md), [0006-export-format-zip.md](../adr/0006-export-format-zip.md)
- **연관 spec**: [manifest-schema.md](../spec/manifest-schema.md) (ZIP 내부 구조·manifest 전체 스키마)
- **연관 API**: `GET /admin/orders` · `GET /admin/orders/{id}` · `PATCH /admin/orders/{id}/start-processing` · `PATCH /admin/orders/{id}/complete` · `GET /admin/orders/{id}/export` (단건 ZIP) · **`PATCH /admin/orders/batch/start-processing`** · **`POST /admin/orders/batch/export`** (다중 ZIP) · **`GET /admin/dashboard`**
- **연관 코드**: `frontend/src/app/admin/page.tsx` (대시보드) · `frontend/src/app/admin/orders/page.tsx` (테이블) · `frontend/src/app/admin/orders/[id]/page.tsx` (상세)
- **사이드바 정책**: **`관리자 ▾` 아코디언 추가** (0.3 변경). 자식 2개 — `대시보드`(`/admin`) · `주문 조회`(`/admin/orders`). 부모 클릭은 펼침 토글만, 라우팅 X. 자식 활성 시 부모 자동 펼침. localStorage `sidebar:admin-expanded` 영속

---

## 1. 목적

> "파트너(가상 스위트북)가 접수된 주문을 ZIP으로 받고, 인쇄가 끝나면 완료 처리하는 곳."

Lv3 평가의 핵심 산출물. *"ZIP 내보내기 & 처리 시작"* 원클릭이 본 화면의 정체성 — 파트너가 한 번의 클릭으로 manifest+이미지가 담긴 ZIP을 받고, 같은 동작이 주문을 `pending → processing`으로 전이시킨다(FR-L3-E06).

---

## 2. 진입 / 이탈

### 진입
| 경로 | 출처 |
|---|---|
| 사이드바 `관리자 ▾ > 대시보드` | `/admin` (운영자 진입의 1차 동선) |
| 사이드바 `관리자 ▾ > 주문 조회` | `/admin/orders` |
| 직접 URL `/admin` · `/admin/orders` · `/admin/orders/{id}` | 평가자 (인증 없이 접근, FR-L2-A01) |
| `/admin` 일괄 처리 패널 `[선택해서 처리]` | `/admin/orders?select=manual` (선택 모드 0건 시작) |
| `/admin/orders` 행 클릭 | `/admin/orders/{id}` |

### 이탈
| 액션 | 라우트 |
|---|---|
| `/admin` `[📦 N건 모두 책으로]` 클릭 | (페이지 유지) — 대시보드 안 일괄 모달 → ZIP + 일괄 상태 전이 |
| `/admin/orders` `[처리하기]` 클릭 | (페이지 유지) — 선택 모드 진입 |
| `/admin/orders` `[선택한 N건 처리]` 클릭 | (페이지 유지) — 일괄 모달 → ZIP + 일괄 상태 전이 |
| `/admin/orders/{id}` ← 뒤로 | `/admin/orders` |
| **단건 "ZIP 내보내기 & 처리 시작" 클릭** | (페이지 유지) — `GET .../export` 호출(Blob 다운로드 트리거) → 다운로드 성공 시에만 `PATCH .../start-processing` 호출 → 상태 timeline 업데이트. 다운로드 실패면 `pending` 유지 후 사용자가 다시 클릭 |
| **단건 "완료 처리" 클릭** | (페이지 유지) — `PATCH .../complete` → 상태 timeline 업데이트 |
| **단건 "ZIP 다시 받기" 클릭** (processing 상태 보조) | (페이지 유지) — `GET .../export`만 호출. 상태 전이 X. 분실/재발급 복구 용도 |

---

## 3. 상태 분기

### 3.1 `/admin` (대시보드)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Dashboard** | `GET /admin/dashboard` 200 | §5.11~5.12·5.14~5.15 3영역 (헤더 + KPI 4 · 처리해야 하는 건 카드 · 7일 차트) |
| **EmptyAll** | KPI 4종 합 0 + 처리해야 하는 건 `total === 0` + weeklyTrend 누적 0 | *"아직 처리할 주문이 없어요."* — 헤더+안내 한 영역만 노출, KPI/카드/차트 비렌더 (코드: `admin-dashboard-shell.tsx` `isEmpty` 분기) |
| **Loading** | 첫 fetch | 카드·차트 skeleton |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

### 3.2 `/admin/orders` (테이블)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Table** | 주문 ≥ 1건 | §5.2 테이블 + 상태 필터 + 정렬 + 페이지네이션 + `[처리하기]` 버튼 |
| **SelectionMode** | `[처리하기]` 또는 `?select=manual` 진입 | §5.16 sticky 띠 + 체크박스 컬럼 + `[모두 선택]/[해제]/[취소]/[선택한 N건 처리]` |
| **EmptyAll** | 주문 0건 | *"아직 처리할 주문이 없습니다."* + (보조) "/orders 목록 확인" 링크 |
| **EmptyFiltered** | `?status=X` 필터로 0건 | *"이 상태의 주문이 없습니다."* + "전체 보기" 링크 |
| **BulkConfirm** | `[선택한 N건 처리]` 또는 대시보드 `[N건 모두 책으로]` | §5.17 확인 모달 |
| **BulkResult** | 일괄 응답에 `failed.length > 0` | §5.17 결과 모달 (성공·실패 분리, 단건 재시도) |
| **Loading** | 첫 fetch | 테이블 행 skeleton |
| **Error** | 4xx/5xx | 안내 + 다시 시도 |

### 3.3 `/admin/orders/{id}` (상세)
| 케이스 | 조건 | 화면 |
|---|---|---|
| **Detail** | `GET /admin/orders/{id}` 200 | §5 상세 (메타 + cover + summary + **dailyPages 전체** + 상태 timeline + 액션) |
| **OrderNotFound** | 404 `ORDER_NOT_FOUND` | Next.js `notFound()` |
| **Exporting** | ZIP 다운로드 진행 중 | 액션 버튼 disabled + 스피너 + *"ZIP 만들고 있어요…"* |
| **TransitionInvalid** | 사용자가 직접 URL 진입 후 잘못된 전이 시도 (`409 INVALID_STATUS_TRANSITION`) | 토스트 안내 + 상세 새로고침 |

---

## 4. 레이아웃

> **데스크탑 우선** — 운영자 화면이라 모바일 비중 낮음. <768px도 동작은 하지만 디자인 디테일은 데스크탑 1순위.

### `/admin` 대시보드 (≥1024px)
```
┌─sidebar─┬──────────────────────────────────────────────┐
│ 관리자 ▾│ (헤더 — 공통)                                 │
│  대시보드│                                              │
│  주문조회│ 관리자 대시보드                              │
│         │ 접수 N · 처리 중 N · 이번 주 완료 N           │
│         │                                              │
│         │ ┌─KPI 4카드 (가로 4분할)──────────────────┐  │
│         │ │ [오늘 접수] [대기] [처리중] [이번주 완료]│  │
│         │ └────────────────────────────────────────┘  │
│         │                                              │
│         │ ┌─처리해야 하는 건 ★────────────────────────┐  │
│         │ │ 처리해야 하는 건  실패 N · 접수 M         │  │
│         │ │ [선택하기] [📦 처리 (N)]                  │  │
│         │ │ ─────────────────────────────────────── │  │
│         │ │ ☐ 주문 #abc123  윤서의 4월  1권          │  │
│         │ │     2026.04.25 17:33                    │  │
│         │ │ ☐ 주문 #def456  ⚠ 실패  …               │  │
│         │ │ … (5개 + [더 보기])                       │  │
│         │ └────────────────────────────────────────┘  │
│         │                                              │
│         │ ┌─최근 7일 추이 (mini chart)──────────────┐  │
│         │ │  접수 ▌(초록) 완료 ▌(파랑)               │  │
│         │ │  4/23  4/24  4/25  4/26  4/27  4/28 4/29│  │
│         │ │  ↑ X축 라벨 클릭 → /admin/orders       │  │
│         │ └────────────────────────────────────────┘  │
└─────────┴──────────────────────────────────────────────┘
```

> 0.4에서 §5.13 일괄 처리 패널·§5.14 Top 3 카드는 모두 제거되고, "처리해야 하는 건" 페이지네이션 카드 한 개로 일원화됨.

### `/admin/orders` 테이블 (≥1024px)
```
┌─sidebar─┬──────────────────────────────────────────────┐
│ 관리자 ▾│ (헤더 — 공통)                                 │
│  대시보드│                                              │
│  주문조회│ 관리자 — 주문 조회                            │
│         │ 모두 N건 (접수 N · 처리 중 N · 완료 N · 취소 N)│
│         │                                              │
│         │ [전체][접수][처리중][완료][취소]  정렬▾ [처리하기]│
│         │                                              │
│         │ (선택 모드 ON일 때 sticky 띠)                  │
│         │ ┌─선택 모드 — N건 선택 ─────────────────────┐  │
│         │ │ [모두 선택][해제]    [취소] [선택한 N건 처리]│  │
│         │ └──────────────────────────────────────────┘  │
│         │                                              │
│         │ ┌────────────────────────────────────────────┐ │
│         │ │☐│ ID | 프로젝트명 | 기간 | 수량 | 상태 |생성일│ │
│         │ ├────────────────────────────────────────────┤ │
│         │ │☐│clxo…|2026 봄  |02.01~04.30·89일|1권|접수|…│ │ ← pending 행만 체크박스
│         │ │—│clxo…|2025 겨울|11.01~01.31·92일|2권|완료|…│ │ ← non-pending은 "—"
│         │ └────────────────────────────────────────────┘ │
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
│         │ │ 표지    │ 주문 #clxo1abc...   [상태 뱃지] │   │
│         │ │ 4:5    │ 2026 봄 다이어트                │   │
│         │ │        │ 2026.02.01 ~ 2026.04.30        │   │
│         │ │        │ 1권                            │   │
│         │ │        │ 4월 25일 17:33 접수             │   │
│         │ │        │ 사용자 시점으로 보기 →          │   │
│         │ └────────┴───────────────────────────────┘   │
│         │                                              │
│         │ ┌──────────────────────────────────────────┐ │
│         │ │ 진행 상황 (timeline)                      │ │
│         │ │ ● 접수 — ○ 처리 중 — ○ 완료                │ │
│         │ ├──────────────────────────────────────────┤ │
│         │ │ [📦 ZIP 내보내기 & 처리 시작]             │ │
│         │ │ (pending에서만 활성)                      │ │
│         │ │                                          │ │
│         │ │ [✓ 완료 처리]  [📥 ZIP 다시 받기]          │ │
│         │ │ (processing에서만 활성)                   │ │
│         │ │                                          │ │
│         │ │ "이 주문은 종결됐어요."                   │ │
│         │ │ (completed / cancelled)                  │ │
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

> §5.1~5.10은 `/admin/orders` (테이블)·`/admin/orders/{id}` (상세) 컴포넌트. §5.11~5.17은 `/admin` (대시보드) + 일괄 처리 컴포넌트 (0.3 신규).

### 5.1 `/admin/orders` 페이지 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| 페이지 제목 (h2) | "관리자 — 주문 조회" | 정적 |
| 보조 텍스트 | `모두 ${total}건 (접수 N · 처리 중 N · 완료 N · 취소 N)` | API 06 §1 응답의 `counts` |
| 상태 필터 칩 (5종) | "전체"·"접수"·"처리 중"·"완료"·"취소" — 00-layout §6.2 색 | URL `?status=` |
| 정렬 드롭다운 | "최신순"(`createdAt:desc` 기본) / "오래된 순"(`createdAt:asc`) | URL `?sort=` |
| **`[처리하기]` 버튼** | 헤더 우측. pending ≥ 1 일 때만 활성. 클릭 시 §5.16 선택 모드 진입 | 클라이언트 상태 |

### 5.2 주문 테이블
| 컬럼 | 표시 | 출처 |
|---|---|---|
| ID | 마지막 6자리 (예: `…1abc23`) — full id는 hover tooltip | `id` |
| 프로젝트명 | 텍스트 | `projectName` |
| 기간 | `2026.02.01 ~ 2026.04.30 · 89일` | `rangeStart`·`rangeEnd` |
| 수량 | `N권` (기간 컬럼 옆) | `quantity` |
| 상태 | 뱃지 (00-layout §6.2 4종) | `status` |
| 생성일 | `2026.4.25 17:33` (한국어 단일 포맷) | `createdAt` |
| 행 클릭 | `/admin/orders/{id}` | stretched-link 또는 `<tr role="link">` |

### 5.3 페이지네이션
*"이전 페이지"·"다음 페이지"* 또는 숫자 페이지. 03-history *"더 꺼내기"* 패턴은 운영자 화면엔 부적합 — **숫자 페이지 컨트롤** 권장.

### 5.4 `/admin/orders/{id}` 상세 메타·표지
| 영역 | 표시 | 출처 |
|---|---|---|
| ← 주문 목록으로 | `/admin/orders` (코드: `admin-order-meta.tsx`의 Link) | — |
| 책 표지 (4:5 thumb) | `cover.coverSourcePath` 또는 placeholder | `snapshot.cover.coverSourcePath` |
| 주문 ID + 상태 뱃지 | `주문 #clxo1abc...` (전체 표시 — 운영자 시점이라 풀 ID OK) + `OrderStatusBadge` | `id`, `status` |
| 책 제목 | `cover.title` | API |
| 기간 | `cover.period` | API |
| 주문 권수 | `N권` (기간 줄 아래) | `quantity` |
| 접수 시각 | `4월 25일 17:33 접수` (KST `Intl.DateTimeFormat`) | `createdAt` |
| **사용자 시점으로 보기 →** | `/orders/{id}` 점프 링크 (평가 시연 시 같은 주문이 사용자 화면에서 어떻게 보이는지 확인) | — |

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
| **📦 ZIP 내보내기 & 처리 시작** | `status === "pending"`만 | ① 다이얼로그 *"ZIP을 내려받고 처리를 시작할까요?"* — 본문 *"{책 제목}의 책을 ZIP으로 내려받고, 동시에 주문 상태가 처리 중으로 바뀝니다. 처리 시작 이후에는 취소할 수 없어요."* → ② `GET .../export` 호출 → ③ Blob을 `URL.createObjectURL` + `<a download>` 트리거로 브라우저 다운로드 → ④ **다운로드 성공 시에만** `PATCH .../start-processing` 호출 → ⑤ `router.refresh()`로 상세 새로고침 (timeline 갱신). 다운로드 실패면 `pending` 유지(사용자 재시도). |
| ✓ 완료 처리 | `status === "processing"`만 | 다이얼로그 *"이 주문을 완료 처리할까요?"* — 본문 *"{책 제목}의 인쇄·발송이 끝났는지 확인했나요? 완료 상태로 바꾸면 더 이상 어떤 상태로도 되돌릴 수 없어요."* → `PATCH .../complete` → 상세 새로고침 |
| **📥 ZIP 다시 받기** (보조) | `status === "processing"`만 | `GET .../export`만 호출. **상태 전이 X** — 운영자가 ZIP 분실/이전 시도 실패 시 재발급 용도. 토스트 *"ZIP을 다시 내려받았어요."* |
| (액션 없음) | `completed` / `cancelled` | 안내 *"이 주문은 종결됐어요."* |

> **원클릭 = ZIP-then-Start 두 호출의 시퀀스**(코드 SoT — `admin-order-shell.tsx:105-145` `handleStartAndExport`). ZIP이 사용자 손에 들어왔을 때만 상태를 처리 중으로 전이시켜, 다운로드 실패 시 `pending` 그대로 두어 재시도 가능하게 한다. API 07 §1·API 06 §3 주석과 정합.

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

### 5.10 부분 실패 안전망 (단건 — ZIP-then-Start 시퀀스 분기)

코드(`admin-order-shell.tsx:105-145`)는 다음 4분기를 토스트로 처리:

| 분기 | 표시 | 후속 |
|---|---|---|
| ZIP 성공 + start 성공 | `toast.success("ZIP을 내려받았어요. ({filename})")` | `router.refresh()` — timeline 갱신 |
| ZIP 성공 + start 409(`INVALID_STATUS_TRANSITION`) | `toast.warning("ZIP을 내려받았어요. 다른 곳에서 이미 처리가 시작된 상태예요.")` | `router.refresh()` — 다른 탭에서 이미 전이된 케이스 |
| ZIP 성공 + start 그 외 실패 | `toast.warning("ZIP은 내려받았지만 상태 전이에 실패했어요. 다시 시도해 주세요.")` | `router.refresh()` |
| ZIP 실패 | `toast.error(에러 메시지)` | `pending` 유지 — 사용자가 다시 클릭하면 됨 |

- `processing` 상태에서 ZIP만 분실됐다면 §5.6의 **📥 ZIP 다시 받기** 보조 버튼 사용 (상태 전이 일으키지 않음).
- status 롤백은 어떤 분기에서도 X — ZIP-then-Start 순서로 잡았기 때문에 그럴 필요가 없다.

---

### 5.11 `/admin` 대시보드 헤더 (0.3 신규)
| 영역 | 표시 | 출처 |
|---|---|---|
| 페이지 제목 (h2) | "관리자 대시보드" | 정적 |
| 보조 텍스트 | `모두 ${kpi.totalPending + kpi.totalProcessing + ...}건 (접수 N · 처리 중 N · 완료 N · 취소 N)` | `GET /admin/dashboard` `kpi` + 별도 counts 호출 또는 `GET /admin/orders` 동시 호출 |

### 5.12 KPI 4카드 (0.3 신규)
| 카드 | 출처 | 카피 |
|---|---|---|
| 오늘 접수 | `kpi.todayPending` | "오늘 새로 들어온 주문" |
| 대기 중 | `kpi.totalPending` | "처리를 기다리는 주문" |
| 처리 중 | `kpi.totalProcessing` | "지금 만들고 있는 책" |
| 이번 주 완료 | `kpi.thisWeekCompleted` | "이번 주 보낸 책" |

- 가로 4분할 (≥1024px), 모바일은 2x2.
- 카드 클릭은 라우팅 X (단순 표시 — 가독성 우선).

### 5.13 ~~일괄 처리 패널~~ (0.3 → 0.4 **제거**)
0.3에서 도입했던 `[📦 N건 모두 책으로]` + `[선택해서 처리]` 두 버튼 카드는 **제거**. 일괄 처리 진입점은 §5.14 "처리해야 하는 건" 카드 헤더의 `[선택하기]/[처리]` 버튼 + `/admin/orders` `[처리하기]` 두 곳으로 일원화.

### 5.14 처리해야 하는 건 (0.4 — Top 3 카드를 페이지네이션 리스트로 교체)

> 0.3의 "가장 오래 기다린 Top 3" 카드가 0.4에서 본격 페이지네이션·체크박스 카드로 진화.

#### 카드 헤더
| 영역 | 표시 | 출처 |
|---|---|---|
| 카드 제목 | "처리해야 하는 건" | 정적 |
| 두 카운트 | `실패 N · 접수 M` (`N` = 일괄 시도에서 실패한 건, `M` = 신규 접수 = 전체 pending - 실패) | `kpi.failedExportPending` + `kpi.totalPending` |
| `[선택하기]` 버튼 | 클릭 시 모든 행에 체크박스 등장. 다시 클릭 시 선택 모드 종료 + 체크 초기화 | 클라 상태 |
| `[처리]` 버튼 | `[선택하기]` 옆. 선택 모드 ON + 체크된 건이 1건 이상이면 활성. 클릭 시 §5.17 확인 모달 | 클라 |

#### 카드 본문 — 페이지네이션 리스트
| 영역 | 동작 | 출처 |
|---|---|---|
| 정렬 | `sort=createdAt:asc` (오래된 것 먼저 — "처리해야 하는" 의미상 자연스러움) | 코드: `admin-pending-list.tsx`/`admin-dashboard-shell.tsx` |
| 초기 표시 | **5개** (`?status=pending&sort=createdAt:asc&limit=5&offset=0`) | RSC fetch |
| `[더 보기]` 버튼 | 클릭 시 5개 추가 로드 (`offset += 5`). 누적된 items에 append (클라 useState) | 클라 fetch + state 누적 |
| 더 이상 없음 | `items.length >= total` 시 버튼 비노출 | — |
| 행 표시 | 주문번호(마지막 6자리, `…abc123`) · 프로젝트명 · `N권` · 접수일(KST `YYYY.MM.DD HH:mm`) · ⚠ 실패 태그(`lastExportFailureCode`가 NOT NULL일 때, `title`에 errorCode 노출) | `AdminOrderListItem` |
| 행 hover | (별도 Tooltip 없음 — 행이 짧고 ID 단축형이라 충분) | — |
| 체크박스 (선택 모드 ON 시) | 체크박스 직접 클릭으로 토글 (행 자체 클릭 토글은 X — 카드는 `/admin/orders` 테이블과 달리 행 클릭 라우팅 없음) | 클라 |
| 빈 풀 | `items.length === 0`이면 "지금은 처리할 주문이 없어요." + 카드 헤더 [선택하기] 버튼 비활성, [처리] 버튼은 선택 0건이라 비활성 | — |

#### 데이터 출처 변경 (0.4)
- 0.3의 `oldestPending` 응답 필드는 **제거** (06 §6 변경 참조)
- 본 카드는 `GET /admin/orders?status=pending&limit=5&offset=N` (06 §1) 호출. 응답 item에 `lastExportFailureCode`/`At` 포함
- 카드 헤더 카운트는 `GET /admin/dashboard` 응답의 `kpi.failedExportPending` + `kpi.totalPending` 조합

### 5.15 최근 7일 추이 미니 차트 (0.3 신규)
- recharts BarChart — 막대 2종. **접수=`weeklyTrend[].pending`(초록 `--color-chart-1, #6d955e`)·완료=`weeklyTrend[].completed`(파랑 `--color-chart-2, #4a78c1`)** (코드: `admin-weekly-chart.tsx`).
- X축 라벨: `M.D` (`weeklyTrend[].date`에서 변환).
- X축 라벨 클릭 시 `/admin/orders`로 점프(필터 없이 기본 목록). 일자별 필터링은 **Post-MVP**.
- 7일치 데이터가 모두 0인 날짜도 0으로 표시 (빈 막대).
- 차트 폭/높이는 `ResizeObserver`로 wrapper 측정 후 numeric으로 부여 (recharts `<ResponsiveContainer>` 미사용 — `weight-chart` 패턴 차용).

### 5.16 `/admin/orders` 선택 모드 (0.3 신규)
| 영역 | 표시 | 출처 |
|---|---|---|
| sticky 상단 띠 | `선택 모드 — N건 선택  [모두 선택] [해제]  [취소] [선택한 N건 처리]` | 클라 상태 |
| 체크박스 컬럼 | 첫 컬럼. **pending 행에만 렌더**, non-pending 행은 빈 셀 | `row.status === 'pending'` |
| `[모두 선택]` | 현재 페이지의 pending 모두 체크 | 클라 |
| `[해제]` | 빈 Set | 클라 |
| `[취소]` | 선택 모드 종료 + 체크 초기화. ESC 키도 동일 | 클라 |
| `[선택한 N건 처리]` | N=0이면 비활성. 클릭 시 §5.17 확인 모달 | 클라 |
| 행 클릭 (선택 모드 ON) | 상세 진입 비활성. 행 클릭이 곧 체크박스 토글 (pending 행만) | 클라 |
| 페이지 이동 / 필터 변경 / 정렬 변경 | 선택 모드 자동 종료 + 체크 초기화 (떠내려간 선택 사고 방지) | 클라 |

**진입 경로 두 갈래** (시작 상태가 다름):
1. `[처리하기]` 클릭 → 선택 모드 + **0건 시작** (운영자가 직접 골라서 체크)
2. `?select=manual` 진입 (대시보드 `[선택해서 처리]` 점프) → 선택 모드 + **0건 시작** (1과 동일)
> 사용자 명세상 "처리하기 누르면 체크박스 활성화 + 일괄선택 버튼 활성화 → 일괄선택 누르면 자동 전체 체크"라 진입 시 **0건이 시작점**이고, `[모두 선택]`이 일괄선택 역할.

### 5.17 일괄 처리 확인·결과 모달 (0.3 신규, 두 진입점 공유)

#### 확인 모달
| 영역 | 표시 |
|---|---|
| 제목 | `N건을 한 권의 책으로 만드시겠어요?` |
| 미리보기 | 선택된 주문 리스트 (스크롤, 최대 200px). 행: `주문 #abc... — 윤서의 4월` |
| 경고 | `⚠ 이 작업은 되돌릴 수 없어요. ZIP 다운로드가 끝나면 N건의 상태가 처리 중으로 바뀝니다.` |
| 액션 | `[취소]` `[📦 책 만들기 시작]` |

#### 진행 시퀀스
1. 확인 → `POST /admin/orders/batch/export` (07 §2) — Blob 응답
2. Blob을 `URL.createObjectURL` + `<a download>` 트리거로 브라우저 다운로드
3. fetch 성공이 곧 "사용자에게 파일이 도달했다" 신호 — **다운로드 fetch 성공 후에만** `PATCH /admin/orders/batch/start-processing` (06 §5) 호출
4. `failed.length === 0` → 토스트 *"N건이 처리 중으로 바뀌었어요"* + 선택 모드 종료 + `router.refresh()`
5. `failed.length > 0` → 결과 모달 표시

#### 결과 모달 (실패 케이스)
| 영역 | 표시 |
|---|---|
| 헤드라인 | `N건 중 M건은 처리됐고, ${failed.length}건은 실패했어요.` |
| 성공 섹션 | 성공 N건 ID 리스트 (간단) |
| 실패 섹션 | 실패 행 N개. 각 행: `주문 #abc... — 실패 사유 (errorCode 한국어 message) — [다시 처리]` |
| `[다시 처리]` | 단건 `PATCH /admin/orders/:id/start-processing` 호출 → 성공 시 그 행만 사라짐 |
| 닫기 | 결과 모달 닫기. 선택 모드 종료 + `router.refresh()` |

> 사용자 결정사항 — **자동 재시도 X**. 운영자가 실패 사유(이미 processing·삭제됨 등)를 직접 판단 후 단건 재시도하거나 무시.

---

## 6. 표시·입력 데이터 ↔ 출처 매핑

| UI | 출처 | 비고 |
|---|---|---|
| 테이블 메타 | `GET /admin/orders?status&sort&limit&offset` | RSC 1회 + 페이지네이션. **응답에 `counts` 포함**(BE-AD1 ✅) |
| 상태 카운트 | `GET /admin/orders` 응답의 `counts: {pending,processing,completed,cancelled}` (BE-AD1 ✅) | status 필터 무관하게 풀 전체에서 산출. 별도 호출 불필요 |
| 상세 메타·표지·timeline·요약 | `GET /admin/orders/{id}` 응답 (`AdminOrderResponseDto` — snapshot 전체 포함) | API 06 §2 |
| dailyPages 전체 | `GET /admin/orders/{id}` 응답 `snapshot.dailyPages[]` | 사용자 시점 응답엔 없음 |
| ZIP 내보내기 시퀀스 | `GET .../export` (Blob) → 다운로드 성공 시 `PATCH .../start-processing` (코드 SoT) | API 06 §3 + API 07 §1 |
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
| **"ZIP 내보내기 & 처리 시작" 클릭** | 다이얼로그 → export Blob → 브라우저 다운로드 → 다운로드 성공 시에만 start-processing → 상세 새로고침 |
| 부분 실패 (ZIP 후 start 실패) | 토스트 4분기 (§5.10) — 상태 롤백 X |
| "ZIP 다시 받기" 클릭 (processing) | export Blob만 재호출 — 상태 전이 X |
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
- ~~일괄 상태 전이 (체크박스 다중 선택)~~ — **0.3에서 구현됨** (§5.16~5.17)
- ZIP 미리보기 (다운로드 전 manifest 확인) — 다운로드만
- 상태 자유 전이 (예: `completed → pending` 되돌리기) — ERD §5.2 매트릭스 위반
- 일일 페이지 편집 (사용자 화면 책임)
- 결제·배송 정보 표시 (Post-MVP)
- ~~통계 대시보드 (총 매출·일별 주문 수 등) — Post-MVP~~ — **0.3에서 일부 도입** (KPI 4·Top3·7일 추이). 매출은 Post-MVP 유지
- 주문 알림·이메일 발송
- 외부 파트너 API 직접 송신 (과제 안내문 "외부 의존 없이" 위배) — ZIP 다운로드까지만, 이후 전달은 운영자 수동
- 일괄 완료 처리 (`processing → completed`) — 본 0.3 범위 외, 백엔드 패턴 동일하니 추후 확장 가능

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
| 0.1.1 | 2026-04-27 | 화면 1차 구현 + 시니어 검증(2라운드 + 핀포인트 2건) 완료 — A1(클릭형 row `<tr role="link">`)·A2(URL.revokeObjectURL 1초 비동기)·B1(mock seed mutation)·B2(`<th scope="col">`)·B3(풀 ID Tooltip)·B4(EmptyAll 보조 링크)·B5(주문 상태 뱃지 토큰 중립화 — `.diet-order-status-badge` + 03 alias). C2 시간 포맷 hydration mismatch 해소(getUTCHours 통일 + force-dynamic). §11 BE-AD5~AD8 박제. **C1(timeline 즉시 갱신)은 BE-AD8로 dev 한계 인정 + 평가자 안내 박제** — production build 시연 권장 |
| 0.1.2 | 2026-04-28 | **BE-AD5 ✅ 완료** — `apiFetch` 도메인 에러 매핑(05 BE-E1·06 BE-PF1과 일괄). `getAdminOrder`에 try/catch + `ORDER_NOT_FOUND` → null 매핑(mock·실 백엔드 양쪽 정합). `INVALID_STATUS_TRANSITION` 분기 4 곳 활성화 검증. 시니어 A·B 병렬 검증 통과 |
| 0.1.3 | 2026-04-28 | **BE-AD1 ✅ 완료** — `GET /admin/orders` 응답에 `counts: {pending,processing,completed,cancelled}` 객체 추가. 칩 라벨 카운트용 추가 호출 제거(2회 → 1회 fetch). 사용자 시점 BE-OU1과 같은 PR(같은 `OrderStatusCounts` 모양 공유). ADR-0005 영향 없음(snapshot 무관 보강). backend unit 138 통과·frontend tsc·eslint 통과 |
| 0.2.0 | 2026-04-29 | **BE-AD6·BE-AD8 ✅ 해소** — frontend mock dead code 일괄 정리. `lib/mock/admin.ts`(시드 풀·timeline mutation 시뮬) 삭제, `listAdminOrders`/`getAdminOrder`/`startProcessing`/`completeOrder`/`exportOrderZip` 분기 제거 → 실 backend 호출만. ZIP은 backend `archiver` 실 스트림(3MB+ 검증). 평가자 안내 박제 제거(dev/production 차이 없음). BE-AD7은 후속 후보로 박제 유지 |
| 0.2.1 | 2026-04-29 | **BE-AD7 ✅ 해소 + caseId 잔재 정리** — 시간 포맷 5종(admin-orders-table·admin-order-meta·order-card·order-detail-meta·order-timeline)을 `Intl.DateTimeFormat` + `timeZone: 'Asia/Seoul'`로 일괄 교체(KST 표시). mock 토글용으로 박제됐던 `caseId`/`_caseId` 시그니처·Props·searchParams·의미 없는 코멘트 일괄 제거(약 30곳). 미사용 design-asset 2종(guide.png·logo.png) 삭제. backend 변경 0건 |
| 0.3 | 2026-04-29 | **사이드바 아코디언 + 대시보드 + 일괄 처리 도입** — `/admin`을 대시보드(KPI 4 + 일괄 처리 패널 + Top3 + 7일 차트)로 교체, 주문 테이블은 `/admin/orders`로 이전. 사이드바 의도적 제외 정책 폐기, `관리자 ▾` 아코디언 신설(자식: 대시보드 / 주문 조회). `/admin/orders`에 `[처리하기]` → 선택 모드(체크박스 + `[모두 선택]/[해제]/[취소]/[선택한 N건 처리]`) 추가. 신규 §5.11~5.17. 일괄 모달 두 진입점(대시보드 패널 + 주문 조회 선택 모드) 공유. 부분 성공 허용 — 실패 건은 결과 모달에서 운영자가 단건 수동 재시도. NON-GOAL "일괄 상태 전이"·"통계 대시보드" 항목 갱신. 백엔드 보강: 06 §5(batch start-processing) + 06 §6(dashboard) + 07 §2(batch export) |
| 0.4 | 2026-04-29 | **부분 성공 영구 추적 + 대시보드 카드 재설계** — 일괄 ZIP(07 §2) 정책을 **전체 거부 → 부분 성공 허용**으로 전환, 응답 헤더 `X-Export-Result`로 success/failed 메타 분리. 실패 건은 `Order.lastExportFailureCode`·`lastExportFailureAt` 컬럼에 영구 박제(마이그레이션 1개). 0.3의 일괄 처리 패널(§5.13) 제거, Top 3 카드(§5.14) → 페이지네이션 가능한 "처리해야 하는 건" 카드로 진화 — 카드 헤더에 `[선택하기]/[처리]` + `실패 N · 접수 M` 카운트, 5개 + `[더 보기]`, ⚠ 마크. 06 §1 응답 item에 두 failure 필드 추가, 06 §6 `kpi`에 `failedExportPending` 추가 + `oldestPending` 제거. `/admin/orders` `[처리하기]` 모드는 그대로 유지 — 두 화면이 동일 컨트랙트(`POST batch/export` + `PATCH batch/start-processing`) 공유 |
| 0.5 | 2026-04-29 | **screens 정합성 라운드(Task #8) — 코드 SoT 정정 일괄 반영** — ① 단건 시퀀스를 `start-processing → export`에서 코드 실제 순서인 **`export → start-processing`**으로 정정 (§2 Exit · §5.6 액션바 · §5.10 부분 실패 · §6 매핑 표 · §7 인터랙션). ② §5.6에 **📥 ZIP 다시 받기** 보조 버튼 박제(processing 상태 한정, 상태 전이 X — 분실 복구). ③ §5.10을 다이얼로그 → 토스트 4분기로 갱신(`router.refresh` 후 `pending` 유지). ④ §3.1 EmptyAll 조건을 0.4 페이지네이션 카드 기준(`total === 0`)으로 정정, `oldestPending` 잔재 제거. ⑤ §4 layout 그림(대시보드/테이블/상세) 갱신 — 일괄 패널·Top 3 박스 제거 + "처리해야 하는 건" 카드, 테이블 수량 컬럼, 상세 권수·상태 뱃지·사용자 시점 링크 추가. ⑥ §5.4 `← 주문 목록으로` 경로 정정(`/admin` → `/admin/orders`) + 사용자 시점 점프 링크 박제. ⑦ §5.14 카드 본문에 `sort=createdAt:asc` 박제, 행에 `N권` 추가, 행 hover Tooltip 명세 제거(코드에 없음). ⑧ §5.15 색상 정정(접수=초록 chart-1, 완료=파랑 chart-2) + `?date=` 점프는 페이지가 무시하는 후속 보강 자리임을 명시. ⑨ §5.6 다이얼로그 카피를 코드 실제 카피로 갱신. 미박제 3건 중 `?date=`·`?select=manual`은 0.4 시점 박제 확인, **"ZIP 다시 받기"는 본 라운드에서 §5.6에 신규 박제**. PRD/ADR 수정은 별도 제안. |
