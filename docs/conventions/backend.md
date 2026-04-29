# 백엔드 코드 컨벤션 — SweetBook

- **문서 버전**: 1.0
- **작성일**: 2026-04-26
- **성격**: 코드 작성 시 매번 따라야 할 규칙. 신규 코드부터 강제, 기존 코드는 손댈 때 정리.
- **스택**: NestJS 11.1 + Prisma 6.17 + PostgreSQL 17

`CLAUDE.md`의 "절대 지켜야 할 원칙 5개"가 항상 우선한다. 본 문서는 그 위에서 코드 레벨 결정을 통일하기 위한 규칙이다.

---

## 1. 폴더 구조

```
backend/src/
├── <domain>/                          # 도메인 모듈 (예: project, daily-entry, order)
│   ├── dto/
│   │   ├── create-<name>.dto.ts       # POST 입력
│   │   ├── update-<name>.dto.ts       # PATCH 입력 (PartialType 활용)
│   │   ├── <name>-response.dto.ts     # 응답 + 매핑 함수 동거
│   │   └── <name>-query.dto.ts        # 쿼리 파라미터 (필요 시)
│   ├── <domain>.controller.ts
│   ├── <domain>.module.ts
│   ├── <domain>.service.ts
│   ├── <domain>.service.spec.ts       # 1차 패스: happy path + T1 비즈니스 규칙
│   └── <domain>.service.errors.spec.ts # 2차 패스: ErrorCode별 예외
├── common/
│   ├── dto/                           # 진짜 도메인 무관한 것만 (Pagination 등)
│   ├── exceptions/                    # BusinessException 등 도메인 예외 베이스
│   ├── filters/                       # 전역 ExceptionFilter
│   └── error-code.enum.ts             # ErrorCode 카탈로그 단일 진실
├── prisma/                            # PrismaService, PrismaModule
└── main.ts                            # 전역 ValidationPipe·Filter·CORS·prefix·정적 자산
```

**왜 도메인별 폴더인가**: NestJS 모듈 단위 = 도메인 단위로 맞춰 의존 그래프를 폴더 구조에서 바로 읽게 한다. 위임 단위(`CLAUDE.md` §2)와도 일치.

**전역 부트스트랩 — `main.ts`의 책임 (현재 코드 기준)**:
- `setGlobalPrefix('api')` — 모든 라우트에 `/api` prefix 부여 (`docs/api/README §1`의 `Base URL=http://localhost:3001/api`와 정합).
- `useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))` — 알 수 없는 필드 거절 + 자동 형변환.
- `useGlobalFilters(new AllExceptionsFilter())` — `{ statusCode, error, message, code, ...extra }` 응답 모양 통일 (`docs/api/README §3.3`).
- `enableCors({ origin: process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000', credentials: true })` — 프론트와 같은 origin 정책.
- `useStaticAssets(data, { prefix: '/static/' })` — 업로드 이미지 정적 서빙. `globalPrefix('api')`와 분리(프론트 `imageUrl()` 헬퍼와 정합).
- 비표준 도메인 모듈: `dashboard`(GET /dashboard 단일 엔드포인트, 조회 전용), `browse`(GET /projects/:id/calendar) — 별도 엔티티 없이 횡단 조회만 담당.

---

## 2. 책임 분리 — 한 줄 룰

| 레이어 | 해야 할 것 | 절대 하지 말 것 |
| --- | --- | --- |
| **Controller** | 라우팅, `@Body() dto: CreateXxxDto`, HTTP 상태 코드, Service 호출, 응답 매핑 함수 호출 | 비즈니스 분기, Prisma 직접 호출, `$transaction`, `if`로 status 분기 |
| **Service** | 비즈니스 규칙, 상태 머신, Prisma 호출, `$transaction`, `BusinessException` throw | `HttpException` 직접 throw, `@Body`/`@Param` 같은 HTTP 데코레이터 인지 |
| **DTO** | 입출력 모양 + `class-validator` 데코레이터 | 분기 로직, DB 호출 |
| **Mapper 함수** | Prisma 모델 → Response DTO 변환 | 그 외 |

- **Repository 레이어 추가 X.** Prisma 자체가 Repository 역할이고, 한 번 더 감싸면 mock 두 번·테스트 두 번이 되어 `docs/test-strategy.md`의 단위/통합 분담이 무너진다.
- 다른 도메인 Service 의존은 OK. **순환 의존 발생 시** 공통 모듈로 추출하거나 상위 합성 Service 도입.

### 2.1. Controller 예시

```ts
// ✅ Good — 컨트롤러는 라우팅과 매핑만
@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Post()
  async create(@Body() dto: CreateProjectDto): Promise<ProjectResponseDto> {
    const project = await this.projectService.createProject(dto);
    return toProjectResponse(project);
  }
}
```

```ts
// ❌ Bad — 컨트롤러에서 비즈니스 분기·Prisma 호출
@Post()
async create(@Body() dto: CreateProjectDto) {
  const active = await this.prisma.project.findFirst({ where: { status: 'ACTIVE' } });
  if (active) throw new BadRequestException('이미 활성 프로젝트가 있습니다'); // ← Service 책임
  return this.prisma.project.create({ data: dto }); // ← Prisma 직접 호출 금지
}
```

---

## 3. DTO 규칙

### 3.1. 종류 4개로 고정

| 파일 | 용도 | 예시 |
| --- | --- | --- |
| `create-<name>.dto.ts` | POST 입력 | `CreateProjectDto` |
| `update-<name>.dto.ts` | PATCH 입력. `PartialType(CreateXxxDto)` 활용 | `UpdateProjectDto` |
| `<name>-response.dto.ts` | 응답 모양 + `to<Name>Response()` 매핑 함수 | `ProjectResponseDto` |
| `<name>-query.dto.ts` | 쿼리 파라미터 (필요 시) | `ListProjectQueryDto` |

### 3.2. 응답은 반드시 매핑 함수 거치기

Prisma 모델을 컨트롤러 응답으로 그대로 반환하지 않는다. `<name>-response.dto.ts` 안에 변환 함수가 동거한다.

```ts
// project/dto/project-response.dto.ts
import type { Project } from '@prisma/client';

export class ProjectResponseDto {
  id: string;
  title: string;
  status: 'ACTIVE' | 'COMPLETED';
  startDate: string;
  endDate: string;
  createdAt: string;
}

// Prisma 모델 → 응답 DTO 변환. snapshot·deletedAt 같은 내부 필드 누출 차단 지점
export function toProjectResponse(project: Project): ProjectResponseDto {
  return {
    id: project.id,
    title: project.title,
    status: project.status,
    startDate: project.startDate.toISOString().slice(0, 10),
    endDate: project.endDate.toISOString().slice(0, 10),
    createdAt: project.createdAt.toISOString(),
  };
}
```

**왜**: ADR-0005(스냅샷 불변)와 soft delete의 `deletedAt`이 응답에 새는 사고를 매핑 함수 한 곳에서 차단한다. `class-transformer`의 `@Exclude`/`@Expose`보다 명시적이고 테스트하기 쉽다.

### 3.3. 위치 — 3회 룰

- 기본은 도메인 안 (`<domain>/dto/`).
- 같은 모양이 **3개 이상 도메인**에 반복될 때만 `common/dto/`로 승격.
- 의심되면 도메인 안에. 잘못된 공유보다 잘못된 중복이 싸다.

### 3.4. class vs interface vs type

| 용도 | 선택 |
| --- | --- |
| API 입출력 DTO | **class** (`class-validator` 데코레이터 필요) |
| 외부 라이브러리 확장 / `implements` 강제 | interface |
| 그 외 (유니온, 매핑 타입, 함수 시그니처) | **type** |

SweetBook 범위에서는 사실상 **class + type** 두 가지로 충분하다.

### 3.5. 검증 데코레이터 위치

`class-validator` 데코레이터는 입력 DTO(`Create*`/`Update*`/`*Query`)에만 붙인다. Response DTO에는 데코레이터 X — 응답은 검증 대상이 아니라 모양 정의다.

---

## 4. 에러 처리 — `ErrorCode` + `BusinessException` 단일 경로

```ts
// ✅ Good — Service에서 도메인 예외만
if (existing) {
  throw new BusinessException(ErrorCode.PROJECT_ACTIVE_ALREADY_EXISTS);
}
```

```ts
// ❌ Bad — Service에서 HttpException 직접 throw
if (existing) {
  throw new BadRequestException('이미 활성 프로젝트가 있습니다'); // ← HTTP 인지 금지
}
```

- HTTP 매핑은 `common/filters/all-exceptions.filter.ts` 단일 책임.
- 새 에러 추가 절차: ① `ErrorCode` enum 추가 → ② filter에서 HTTP status 매핑 → ③ `docs/api/`의 해당 도메인 §"에러" 갱신 → ④ `*.service.errors.spec.ts`에 시나리오 추가.
- 절차를 어기면 클라이언트가 모르는 에러 코드를 받게 된다.

---

## 5. 트랜잭션

- `prisma.$transaction(...)` 호출은 **Service 안에서만**. Controller는 트랜잭션 비인지.
- 여러 도메인 Service 합성이 필요하면 **상위 Service**(예: 주문 생성 시 `OrderService`가 `DailyEntry` 조회·`Order` 생성을 한 트랜잭션으로 묶음)가 트랜잭션을 시작하고, 하위 Service는 `tx` 클라이언트를 인자로 받는다.
- 인자는 `Prisma.TransactionClient` 타입을 받아 트랜잭션 안/밖 둘 다 호출 가능하게 한다.

```ts
async createOrder(dto: CreateOrderDto): Promise<Order> {
  return this.prisma.$transaction(async (tx) => {
    const entries = await this.dailyEntryService.listForRange(dto.from, dto.to, tx);
    const snapshot = buildSnapshot(entries);
    return tx.order.create({ data: { ...dto, snapshot } });
  });
}
```

**왜 Service에 가두는가**: 트랜잭션 경계가 Controller에 새면 HTTP 재시도·타임아웃과 엉켜 ADR-0005의 snapshot 박제가 부분 실패할 수 있다.

---

## 6. 비동기 / 타입 / 환경변수 / 로깅

### 6.1. 비동기
- 모든 비동기는 `async/await`. `.then()` 체이닝 금지.
- Promise를 무시하지 않는다. 의도적 fire-and-forget이면 `void promise` 명시.

### 6.2. 타입
- `any` 금지. 외부 데이터에서 불가피하면 `unknown`으로 받고 좁혀서 사용.
- `as` 단언은 정말 필요할 때만. 파싱은 `class-transformer` 또는 명시적 매핑 함수.
- 함수 반환 타입은 **명시**. 추론에 맡기지 않는다 (외부 노출 함수에 한정).

### 6.3. 환경변수
- `process.env` 직접 접근은 **`main.ts` 부트스트랩(NestFactory.create 전후의 CORS·포트·정적 자산 prefix 등)에 한정**. 그 외 Service·Controller·Module 코드에서는 금지하고, 향후 `ConfigService` 또는 검증된 config 모듈을 통해 접근하도록 옮긴다.
- 본 프로젝트는 ConfigModule을 도입하지 않은 상태이며, `main.ts`에서만 `process.env.PORT`·`process.env.ALLOWED_ORIGINS`를 fallback과 함께 직접 읽는다 (`backend/src/main.ts` 참조). PrismaClient는 `DATABASE_URL`을 런타임에 자체적으로 읽으므로 `dotenv/config`를 `NestFactory.create` 이전에 import 한다.
- 새 환경변수 추가 시 `.env.example`·`.env.test.example` 동시 갱신.

### 6.4. 로깅
- `console.log` 금지. NestJS `Logger` 사용.
- Service당 `private readonly logger = new Logger(XxxService.name);` 한 줄.
- 에러 로그는 `BusinessException`이 던져지는 곳이 아니라 **filter에서 한 번만**. 중복 로그 방지.

### 6.5. import 순서

```ts
// 1) Node·Nest 표준
import { Injectable } from '@nestjs/common';
// 2) 외부 라이브러리
import type { Project } from '@prisma/client';
// 3) 내부 (절대경로 → 상대경로)
import { ErrorCode } from '@/common/error-code.enum';
import { CreateProjectDto } from './dto/create-project.dto';
```

---

## 7. 테스트

`docs/test-strategy.md`가 단일 진실. 컨벤션 측면 요약:

- 도메인당 2개 파일 짝: `*.service.spec.ts`(1차) + `*.service.errors.spec.ts`(2차).
- T1 비즈니스 규칙은 service spec **RED-first** 강제. T3(DTO·Module·마이그레이션) 면제.
- 통합 테스트는 `test/integration/` 도메인당 1~2개 (DB 제약·snapshot 박제).
- E2E smoke는 `test/e2e/`에 **전체 1개** (전역 Pipe·Filter·라우팅 검증).
- **횡단 조회 전용 도메인(`dashboard`·`browse`) 예외**: 분기 로직만 있고 ErrorCode 분기는 1~2개로 수렴 → `*.service.errors.spec.ts`를 별도로 두지 않고 `*.service.spec.ts` 안에서 다룬다. 새 ErrorCode가 추가되어 케이스가 늘어나면 그때 분리.

---

## 8. 메서드 네이밍

| 동작 | 메서드명 | 없을 때 |
| --- | --- | --- |
| 단건 조회 | `get<Name>` | `BusinessException` throw |
| 단건 조회 (관용) | `find<Name>` | `null` 반환 |
| 목록 조회 | `list<Name>` | 빈 배열 |
| 생성 | `create<Name>` | — |
| 수정 | `update<Name>` | 대상 없으면 throw |
| 삭제 (soft) | `delete<Name>` | 대상 없으면 throw |
| 상태 전이 | `<verb><Name>` (예: `cancelOrder`, `completeOrder`) | 잘못된 전이면 throw |

**왜 get/find를 나누는가**: 호출자가 null 체크를 잊는 것이 SweetBook의 최대 위험(존재하지 않는 프로젝트로 주문 시도 등). 메서드명이 책임을 명시하면 빠뜨리지 않는다.

---

## 9. 변경 이력

| 버전 | 날짜 | 변경 내용 |
| --- | --- | --- |
| 1.0 | 2026-04-26 | 초안 — 폴더 구조 / 책임 분리 / DTO 4종 / 에러 / 트랜잭션 / 네이밍 |
