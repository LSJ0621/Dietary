# SweetBook — 감정 중심 다이어트 일지

> 스위트북 바이브코딩 풀스택 개발자 과제 제출물

## 1. 서비스 소개

**한 문장**: 체중 감량자의 하루를 감정과 함께 기록하고, 구간 전체를 한 권의 책으로 주문해 파트너(가상의 스위트북)에게 ZIP으로 넘겨주는 서비스.

**타겟 사용자**: 체중·식단·감정을 함께 기록하고 싶은 1인 다이어터. 기록을 "결과물(책)"로 남기고 싶어 하는 사람.

**주요 기능 (예정)**
- **Lv1 — 서비스 구현**: 프로젝트(다이어트 여정) 생성, 일일 기록(체중·회고·끼니 4슬롯), 대시보드(체중 차트·스트릭·진행률), 달력·리스트 브라우즈
- **Lv2 — 주문 기능**: 프로젝트 구간을 "책으로 주문" (`pending → processing → completed` / `pending → cancelled`), 주문 시점의 콘텐츠를 스냅샷으로 박제 ([ADR-0005](./docs/adr/0005-order-snapshot-policy.md))
- **Lv3 — 데이터 익스포트**: `/admin`에서 주문을 `order-{id}.zip`(=`manifest.json` + `images/`)으로 추출 ([ADR-0006](./docs/adr/0006-export-format-zip.md))

## 2. 실행 방법 (Docker)

```bash
# 1) 저장소 클론
git clone <repo-url>
cd SweetBook

# 2) 환경변수 준비
cp .env.example .env

# 3) 전체 기동 (postgres + backend + frontend)
docker-compose up

# 4) 접속
# - 프론트엔드: http://localhost:3000
# - 백엔드 API: http://localhost:3001
```

### 포트 변경

포트 충돌 시 `.env`의 아래 값만 바꿔 다시 기동하면 된다.

```env
POSTGRES_PORT=5432
BACKEND_PORT=3001
FRONTEND_PORT=3000
```

`NEXT_PUBLIC_API_URL`도 `BACKEND_PORT`를 바꾸면 같이 맞춰 준다 (예: `http://localhost:4001`).

### 테스트 실행 (선택, 약 1~2분)

```bash
docker-compose --profile test up --abort-on-container-exit
# → unit + integration + e2e smoke 결과를 콘솔에 출력한 뒤 컨테이너 자동 종료.
```

`--profile test`를 붙이지 않으면 테스트 컨테이너는 뜨지 않는다. 운영 환경(`docker-compose up`)과 완전히 분리되어 있어 데이터 오염이 없다.

테스트 전략은 [`docs/test-strategy.md`](./docs/test-strategy.md) 참조 — 3 레이어(Service unit / 통합 / E2E smoke), 2-패스 분리, T1 카탈로그 8개.

## 3. 완성한 레벨

**현재 상태: 초기 환경 세팅 단계.** 프레임워크 스캐폴드와 Docker 기동 환경까지 완료. 기능 구현(Lv1~3)은 후속 작업.

| 레벨 | 상태 | 비고 |
|------|------|------|
| 초기 세팅 | ✅ | NestJS 11 + Prisma 6.17 + Next.js 15.5 + Postgres 17 (Docker) |
| Lv1 서비스 | ⏳ | PRD 01~04 기준 TDD로 진행 예정 |
| Lv2 주문 | ⏳ | PRD 05~06 |
| Lv3 익스포트 | ⏳ | PRD 07 |

## 4. 기술 스택 및 아키텍처

선택 이유는 각 ADR에 상세히 정리.

| 영역 | 선택 | ADR |
|------|------|-----|
| 백엔드 | NestJS 11.1 + TypeScript | [ADR-0001](./docs/adr/0001-backend-nestjs.md) |
| ORM | Prisma 6.17 | [ADR-0002](./docs/adr/0002-orm-prisma.md) |
| DB | PostgreSQL 17 | [ADR-0003](./docs/adr/0003-database-postgresql.md) |
| 프론트 | Next.js 15.5 + React 19 + Tailwind v4 + shadcn/ui | [ADR-0004](./docs/adr/0004-frontend-nextjs.md) |
| 주문 정책 | 스냅샷 박제 (불변) | [ADR-0005](./docs/adr/0005-order-snapshot-policy.md) |
| 익스포트 | ZIP (manifest.json + images/) | [ADR-0006](./docs/adr/0006-export-format-zip.md) |

**디렉토리 구조**

```
SweetBook/
├── backend/              NestJS (포트 3001)
├── frontend/             Next.js (포트 3000)
├── docker-compose.yml    postgres + backend + frontend
├── data/                 PostgreSQL 볼륨 (gitignore)
├── docs/
│   ├── adr/              아키텍처 결정 기록 0001~0006
│   ├── erd/              데이터 모델 정의
│   ├── prd/              기능 스펙 01~07
│   └── ai-log.md         AI 활용 로그
├── .env / .env.example   환경변수
└── .mcp.json             MCP (Playwright · Postgres)
```

**추가 설계 문서**
- 과제 분석: [`docs/스위트북_과제분석.md`](./docs/스위트북_과제분석.md)
- 기능 스펙: [`docs/prd/README.md`](./docs/prd/README.md)
- 데이터 모델: [`docs/erd/README.md`](./docs/erd/README.md)

## 5. AI 도구 사용 내역

바이브코딩 과제 특성상 AI 활용 과정을 별도 문서에 기록한다.

| AI 도구 | 활용 내용 |
|---------|----------|
| Claude Code | 아키텍처 설계, ADR/PRD/ERD 초안, 코드 생성, TDD 루프 |
| (기타) | 추후 사용 시 추가 |

상세 로그는 [`docs/ai-log.md`](./docs/ai-log.md).

## 6. 설계 의도

전략적 판단·평가 포인트 해석·서비스 기획 배경은 [`docs/스위트북_과제분석.md`](./docs/스위트북_과제분석.md)에 정리되어 있다. 핵심 요지:

- **"콘텐츠 서비스가 본체, 책은 부가 기능"** — 과제 안내문의 요구를 충실히 반영
- **단일 유저·무인증 가정** — 결제·회원·배송은 평가 대상 아님 (FAQ Q2)
- **주문은 스냅샷 박제** — 파트너에게 전달된 데이터가 사후 변경되지 않도록 구조적으로 분리 (ADR-0005)
- **데이터 모델링에 집중** — Lv3의 핵심은 직렬화 능력이며, JSON+ZIP 포맷이 파트너 파이프라인 친화적 (ADR-0006)

더 시간이 있었다면 추가했을 기능은 [`docs/prd/99-post-mvp.md`](./docs/prd/99-post-mvp.md) 참조.

## 7. 개발 (지원자용)

### 호스트에서 직접 실행

```bash
cd backend && npm install
cd frontend && npm install

# 백엔드 dev (Docker 없이 호스트에서)
cd backend && npm run start:dev   # 3001

# 프론트엔드 dev
cd frontend && npm run dev        # 3000

# 백엔드 테스트 (호스트)
cd backend && npm run test:unit          # Service 단위, Prisma mock
cd backend && npm run test:integration   # 실제 테스트 DB 필요 (5433)
cd backend && npm run test:all           # unit + integration + e2e
```

### 테스트 DB 분리 (호스트 integration 실행 시)

```bash
# 1) 테스트 DB만 띄우기
docker-compose --profile test up -d postgres-test

# 2) .env.test 준비 (5433 가리킴)
cp .env.test.example .env.test

# 3) 마이그레이션 + integration 실행
cd backend && DATABASE_URL=postgresql://sweetbook:sweetbook@localhost:5433/sweetbook_test \
  npx prisma migrate deploy
cd backend && npm run test:integration
```

운영 DB(`5432`)와 테스트 DB(`5433`)는 별도 Postgres 컨테이너이며, 테스트 DB는 `tmpfs` 메모리 디스크라 매 기동 시 깨끗.

### 식별자 검증

`docs/erd`·`docs/api`와 코드의 식별자(필드명·ErrorCode 등) 일치 검사:

```bash
cd backend && npm run verify:identifiers
```

도메인 작업 진입 전 매번 실행 권장.
