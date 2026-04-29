# Dietary — 감정 중심 다이어트 일지

> 스위트북 바이브코딩 풀스택 개발자 과제 제출물 (브랜드명: **Dietary**, 저장소·과제 식별자: SweetBook)

## 1. 서비스 소개

**한 문장**: 다이어트의 하루(체중·끼니 4슬롯·감정 회고)를 디지털로 기록하고, 끝낸 구간을 한 권의 책으로 주문해 파트너에게 ZIP으로 넘기는 서비스.

**타겟 사용자**: 체중·식단·감정을 함께 기록하고 싶은 1인 다이어터. 진행 중에는 빠르게 입력하고, 끝낸 다이어트는 종이책으로 회고하고 싶은 사람.

**주요 기능**

- **Lv1 — 콘텐츠 서비스**: 프로젝트(다이어트 여정) 생성·종료, 일일 기록(체중·회고·끼니 4슬롯·사진), 대시보드(체중 차트·스트릭·진행률), 달력·리스트 브라우즈
- **Lv2 — 자체 주문 기능**: 프로젝트 구간을 "책으로 주문" — 상태 머신 `pending → processing → completed` / `pending → cancelled`. 주문 시점의 콘텐츠를 스냅샷으로 박제하여 사후 변경 차단 ([ADR-0005](./docs/adr/0005-order-snapshot-policy.md))
- **Lv3 — 데이터 익스포트**: `/admin`에서 단건 또는 일괄 ZIP 익스포트(`order-{id}.zip` = `manifest.json` + `images/`). 부분 성공 영구 추적 + 일괄 처리 ([ADR-0006](./docs/adr/0006-export-format-zip.md), [spec/manifest-schema.md](./docs/spec/manifest-schema.md))

---

## 2. 실행 방법 (Docker)

```bash
# 1) 저장소 클론
git clone <repo-url>
cd <repo>   # git clone 결과로 생긴 폴더로 이동

# 2) 환경변수 준비
cp .env.example .env

# 3) 전체 기동 (postgres + backend + frontend, 한 번)
docker-compose up

# 4) 접속
# - 프론트엔드: http://localhost:3000
# - 백엔드 API: http://localhost:3001/api
# - 관리자 화면: http://localhost:3000/admin
```

기동에 약 1~2분 소요됩니다 (postgres healthcheck + Prisma migrate + 시드 + Nest·Next 빌드). 시드 데이터(프로젝트 12·주문 30 박제)가 자동으로 들어가 로그인 없이 바로 시연 가능합니다.

### 포트 변경 (포트 충돌 시)

`.env`의 아래 **묶음을 함께** 바꿔야 합니다 — 한쪽만 바꾸면 SSR/CORS/DB 연결 중 하나가 깨집니다.

| 호스트 포트 변경 시 | `.env`에서 함께 바꿀 줄 |
|---|---|
| `BACKEND_PORT=4001` | `NEXT_PUBLIC_API_URL=http://localhost:4001/api` |
| `FRONTEND_PORT=4000` | `ALLOWED_ORIGINS=http://localhost:4000` |
| `POSTGRES_PORT=5433` | `DATABASE_URL=postgresql://sweetbook:sweetbook@localhost:5433/sweetbook` |

`INTERNAL_API_URL`(`http://backend:3001/api`)은 docker-compose 네트워크 내부 통신이라 호스트 포트를 바꿔도 그대로 두면 됩니다.

변경 후 컨테이너 재기동:

```bash
docker-compose down
docker-compose up
```

### 테스트 실행 (선택, 약 1~2분)

```bash
docker-compose --profile test up --abort-on-container-exit
# unit + integration + e2e smoke 결과를 콘솔에 출력 후 컨테이너 자동 종료
```

운영 컨테이너와 분리된 별도 postgres-test(`tmpfs`)에서 실행되어 데이터 오염 없습니다. 테스트 전략은 [`docs/test-strategy.md`](./docs/test-strategy.md) 참조.

---

## 3. 완성한 레벨

**Lv1 · Lv2 · Lv3 모두 구현 완료.**

| 레벨 | 상태 | 주요 구현 내용 |
|------|------|------|
| **Lv1 콘텐츠 서비스** | ✅ | 프로젝트 생성/종료/기간 축소(soft-delete cascade), 일일 기록(체중·회고 1~500자·끼니 4슬롯·사진 업로드 10MB), 대시보드(체중 차트·스트릭·진행률·BE-H1/H2/H4 단일 응답 흡수), 달력 + 월별 리스트(prev-month overflow 표시), 종료 프로젝트 회상 |
| **Lv2 자체 주문 기능** | ✅ | 책 미리보기(구간 조정 + 페이지 네비) → 주문 생성(`POST /orders`, snapshot 박제 + quantity 본체 컬럼 [ADR-0007](./docs/adr/0007-order-quantity-as-body-column.md)), 주문 이력·상세·취소(`pending`만), 상태 머신 강제(`INVALID_STATUS_TRANSITION`), 활성 프로젝트 1개 + 미해결 주문 1개 동시 제약 |
| **Lv3 데이터 익스포트** | ✅ | 단건 ZIP(`GET /admin/orders/:id/export` → `order-{id}.zip` = `manifest.json` + `images/`), 일괄 ZIP(`POST /admin/orders/batch/export` 부분 성공 + `X-Export-Result` 헤더), `Order.lastExportFailureCode/At` 영구 추적, "ZIP 다시 받기"(processing 분실 복구), 운영자 대시보드 KPI 4 + "처리해야 하는 건" 페이지네이션 카드 + 7일 추이 차트 |

핵심 비즈니스 규칙(상태 머신·snapshot 불변·유니크 제약·soft-delete cascade·포트 환경변수화)은 RED-first TDD로 구현됐습니다 — 단위(Service mock) + 통합(실제 테스트 DB) + E2E smoke 3 레이어. 자세한 테스트 전략은 [`docs/test-strategy.md`](./docs/test-strategy.md).

식별자(필드명·ErrorCode·라우트) 일관성을 코드↔문서 양방향으로 검증하는 스크립트:

```bash
cd backend && npm run verify:identifiers
```

---

## 4. 기술 스택 및 아키텍처

선택 근거는 각 ADR에 정리되어 있습니다.

| 영역 | 선택 | 근거 |
|------|------|------|
| 백엔드 | NestJS 11.1 + TypeScript | [ADR-0001](./docs/adr/0001-backend-nestjs.md) |
| ORM | Prisma 6.17 | [ADR-0002](./docs/adr/0002-orm-prisma.md) |
| DB | PostgreSQL 17 (alpine) | [ADR-0003](./docs/adr/0003-database-postgresql.md) |
| 프론트 | Next.js 15.5 + React 19 + Tailwind v4 + shadcn/ui | [ADR-0004](./docs/adr/0004-frontend-nextjs.md) |
| 주문 정책 | 스냅샷 박제 (불변) | [ADR-0005](./docs/adr/0005-order-snapshot-policy.md) |
| 익스포트 | ZIP (`manifest.json` + `images/`) | [ADR-0006](./docs/adr/0006-export-format-zip.md) |
| 권수 모델링 | 본체 컬럼 (snapshot 외부) | [ADR-0007](./docs/adr/0007-order-quantity-as-body-column.md) |

### 디렉토리 구조

```
<repo>/
├── backend/                NestJS — 도메인 모듈(project·daily-entry·order·admin·export·dashboard·browse)
├── frontend/               Next.js App Router — app/(라우트별 _components) + components/(공유) + lib/(api·types)
├── docker-compose.yml      postgres + backend + frontend (+ test profile)
├── data/                   PostgreSQL 볼륨 (gitignore)
├── docs/
│   ├── adr/                아키텍처 결정 0001~0007
│   ├── api/                HTTP 계약 — 도메인별 엔드포인트·DTO·에러
│   ├── erd/                데이터 모델 — Prisma schema와 1:1
│   ├── prd/                기능 스펙 — 도메인별 FR / Post-MVP
│   ├── screens/            화면 명세 — 와이어 + 인터랙션 + 반응형
│   ├── spec/               계약 수준 상세 (manifest-schema)
│   ├── conventions/        코드 컨벤션 (backend / frontend)
│   ├── test-strategy.md    TDD 전략 — 3 레이어 + 2 패스 + T1 카탈로그
│   └── ai-log.md           AI 활용 로그 (시기별 결정·실패 기록)
├── .env.example            환경변수 템플릿
└── .mcp.json               MCP (Playwright · Postgres)
```

### 도메인 단위 책임 분리

NestJS 모듈 단위 = 도메인 단위로 매핑 (Project / DailyEntry+Meal / Order / Admin / Export / Dashboard / Browse). Repository 레이어를 별도로 두지 않고 Prisma 자체를 Repository로 사용 — 단위 테스트와 통합 테스트의 mock 위치 분담을 단순화. 자세한 컨벤션은 [`docs/conventions/backend.md`](./docs/conventions/backend.md), [`docs/conventions/frontend.md`](./docs/conventions/frontend.md).

---

## 5. AI 도구 사용 내역

| 도구 | 활용 내용 |
|---|---|
| **Claude Code (Opus 4.7)** | 아키텍처 설계, ADR/PRD/ERD/screens 초안, 도메인 코드 생성 (TDD 루프), 다중 에이전트 팀(`sweetbook-audit`)으로 코드↔문서 양방향 정합성 audit, 후속 hydration 회귀 진단 및 수정 |
| **Codex (rescue 서브에이전트)** | 진단·rescue 라운드 (Claude Code가 막혔을 때) |
| **Playwright MCP** | 브라우저 자동화로 Lv1~3 핵심 시나리오 6건 회귀 검증 (홈·프로젝트·기록·주문·관리자 ZIP 시퀀스·책 미리보기), `useId()` SSR/CSR 카운터 어긋남 발견 및 수정 검증 |
| **Postgres MCP** | 읽기 전용 DB 검사 (Prisma 마이그레이션 결과 확인, 시드 데이터 검증) |
| **GPT-5.5 이미지 생성** | 디자인 초안 — 대시보드 한 화면을 이미지로 먼저 생성한 뒤 Claude Code에 레퍼런스로 전달 |
| **Google Stitch** | 레이아웃 초안 (디테일은 다른 도구로 대체) |

각 도구 사용 중 겪은 **실패 경험·도구별 편향에 대한 대응**은 [`docs/서술형_문항_답변.md` 문항 4](./docs/서술형_문항_답변.md)에 정리되어 있습니다. 시기별 결정·아키텍처 변경 이력은 [`docs/ai-log.md`](./docs/ai-log.md).

---

## 6. 설계 의도

서비스 기획 의도, 과제 수행 과정, 가장 중요한 판단, AI 도구 실패 경험은 **[`docs/서술형_문항_답변.md`](./docs/서술형_문항_답변.md)** 에 4개 문항으로 정리되어 있습니다.

**더 시간이 있었다면 추가했을 기능**: 인증·다중 사용자, 결제·배송 연동, `/admin/orders?date=` 일자별 필터링, "통계 자세히 보기" 토글, 알림(주문 상태 전이·기록 누락) 등. 자세한 항목과 우선순위는 [`docs/prd/99-post-mvp.md`](./docs/prd/99-post-mvp.md).

전략적 판단·평가 포인트 해석은 [`docs/스위트북_과제분석.md`](./docs/스위트북_과제분석.md)에 정리.
