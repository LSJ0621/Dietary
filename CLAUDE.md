# SweetBook — 감정 중심 다이어트 일지

스위트북 바이브코딩 풀스택 개발자 과제. 체중 감량자의 하루를 기록하고, 구간 전체를 한 권의 "책"으로 주문할 수 있는 서비스. 주문은 파트너에게 ZIP 한 건으로 넘어간다.

- 마감: **2026-04-29 23:59** · Lv1·Lv2·Lv3 전부 구현 목표
- 단일 유저 · 로그인 없음 (`/admin` 포함) · 활성 프로젝트 동시 1개

---

## ⚠️ 절대 지켜야 할 원칙 (MUST)

순서는 중요도 순. 위반 시 재작업.

### 1. TDD — 회귀 안전망
테스트 목적은 "기능·예외 추가 시 영향 범위가 빨개진 테스트로 즉시 보이게 하는 것". 세부 전략은 [`docs/test-strategy.md`](docs/test-strategy.md).

- **3 레이어**: ① Service 단위(주력, Prisma mock) · ② 통합(실제 테스트 DB, 도메인당 1~2개, DB 진실 검증) · ③ E2E smoke(Supertest, 전체 1개, ValidationPipe·Filter·라우팅 검증).
- **2-패스**: 1차 happy path + 핵심 비즈니스 규칙(상태 머신·snapshot 불변·유니크) RED-first → 2차 예외·에러 코드 보강. 파일 분리: `*.service.spec.ts`(정상) / `*.service.errors.spec.ts`(예외).
- **RED-first는 service 비즈니스 로직에만.** DTO·Module·마이그레이션·설정은 면제.
- 커밋 단위는 도메인 또는 의미 있는 기능 묶음. husky pre-commit이 단위+통합을 자동 실행.
- 실패 위치 매핑 — unit 빨강: 분기 로직 / integration 빨강: DB 제약·마이그레이션 / e2e smoke 빨강: 전역 Pipe·Filter·라우팅.
- 테스트는 `docker-compose --profile test up --abort-on-container-exit`로 심사자가 직접 검증 가능하도록 운영과 분리된 컨테이너에서 실행된다.

### 2. 구현 전 계획 승인
비자명한 작업은 계획 제시 후 유저 확인. 의존성 없는 도메인은 서브에이전트 병렬 위임 가능 — **단, 공통 인프라(Prisma 스키마·PrismaModule·ErrorCode·픽스처·전역 필터) 확정 이후에만**. 위임 단위는 도메인(Project / DailyEntry+Meal / Order / Admin / Export).

### 3. 문서 작성 전 사전 승인
`docs/ai-log.md`·`docs/adr/`·`docs/prd/`는 Claude가 단독으로 새로 쓰거나 수정하지 않는다. 초안 제시 → 유저 승인 → Write/Edit. ai-log는 ① AI 도구 오작동·수정 사례 ② 아키텍처 변경 ③ 폐기한 접근만 기록 — 단순 진행 로그 X.

### 4. 스냅샷 불변 (ADR-0005)
주문 생성 시 구간 콘텐츠를 `Order.snapshot` JSON에 박제. 이후 어떤 경로로도 snapshot 수정 X. 상태(`status`·`processingAt`·`completedAt`·`cancelledAt`)는 `Order` 본체 컬럼에서만 관리, `manifest.json`에도 노출 X.

### 5. 비밀 정보 커밋 금지
`.env`는 `.gitignore`. **`.env.example`만 커밋**. 키·비번·토큰을 코드/문서에 하드코딩 X.

---

## 기술 스택

| 영역 | 선택 | ADR |
|------|------|-----|
| 백엔드 | NestJS 11.1 + TypeScript | [0001](docs/adr/0001-backend-nestjs.md) |
| ORM | Prisma 6.17.0 | [0002](docs/adr/0002-orm-prisma.md) |
| DB | PostgreSQL 17 (alpine) | [0003](docs/adr/0003-database-postgresql.md) |
| 프론트 | Next.js 15.5 + React 19 + Tailwind v4 + shadcn/ui | [0004](docs/adr/0004-frontend-nextjs.md) |
| 테스트 | Jest + Supertest (백) · Jest + next/jest + RTL (프론트) | — |

---

## 코드 컨벤션

- 변수·함수 camelCase / 클래스 PascalCase / 파일 kebab-case (예외 없음 — React 컴포넌트도 kebab)
- 주석·커밋 메시지 한국어
- 들여쓰기 2-space

상세 — 도메인별 규칙 (코드 작성 시 매번 적용):
@docs/conventions/backend.md
@docs/conventions/frontend.md

---

## MCP 사용

- **Postgres**: 읽기 전용 쿼리만. 쓰기는 Prisma 마이그레이션·서비스 계층 통해서.

---

## 진입 문서 (읽는 순서)

1. `docs/스위트북_과제분석.md` — 평가 기준·전략적 판단
2. `docs/prd/README.md` — 기능 스펙 인덱스
3. `docs/adr/README.md` — 아키텍처 결정 인덱스
4. `docs/api/README.md` — HTTP 계약 (테스트 입출력 기준)
5. `docs/erd/README.md` — 데이터 모델
6. `docs/test-strategy.md` — 테스트 전략 (회귀 안전망)
7. `docs/ai-log.md` — AI 활용 로그
