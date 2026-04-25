# ADR-0001: 백엔드 프레임워크로 NestJS 11 선택

- **상태**: Accepted
- **작성일**: 2026-04-24

## Context

본 서비스의 백엔드 요구:

- Project · DailyEntry · Order 도메인 CRUD
- **주문 상태 머신** (`pending → processing → completed`, `pending → cancelled`)
- 이미지 업로드 처리
- Lv3 ZIP 익스포트 (아카이빙)
- 관리자 페이지(`/admin`)용 별도 엔드포인트

과제 안내문은 "콘텐츠 서비스가 본체, 책은 그 위 부가 기능" 구조를 요구한다. 즉 과제의 숨은 본질은 **"스위트북 Book Print API를 쓸 법한 외부 B2B 고객사 서비스"** 시뮬레이션이다. 따라서 백엔드 구조가 실제 B2B 서비스처럼 보이는 것이 평가 내러티브에 유리하다.

제약:
- 5일 제출 일정
- 프론트엔드(Next.js) 와 타입 공유 가능하면 이득
- AI 코드 생성 정확도가 일정에 직결 → 학습 데이터 풍부한 스택 우선

## Decision

**NestJS 11.1.x 채택.**

## Consequences

**긍정**
- 모듈·컨트롤러·서비스 3계층 구조가 명확 → 주문 상태 머신을 Service 계층에 깔끔히 격리 가능
- TypeScript 네이티브 → 프론트와 타입 공유 (DTO → API 응답 타입 재사용)
- Swagger·class-validator 내장 → 관리자 API 자동 문서화로 "B2B 파트너 API" 내러티브 강화
- 공식 Prisma 통합 패턴이 문서화돼 있음 (`PrismaService` + `OnModuleInit`)

**부정**
- Express나 Hono 대비 초기 보일러플레이트 많음 (데코레이터·모듈 등록)
- NestJS 10의 multer 관련 CVE(CVE-2025-47944, CVE-2025-48997)를 회피하기 위해 v11로 강제 — v11은 `path-to-regexp` 변경 등 라우팅 breaking change 있음. 단순 REST API 범위에선 영향 없음
- 처음 써보는 프레임워크라면 학습 곡선 존재 (모듈 시스템·DI)

## Alternatives considered

- **Express**: 자유도 높지만 구조 판단에 시간 소모. 본인의 아키텍처 감각을 드러내기 어려움. 데코레이터 기반 검증·Swagger·DI를 직접 조합해야 함 → 5일 일정에 불리.
- **Fastify**: 빠르고 가볍지만 NestJS와 생태계 풍부도·AI 학습 데이터에서 열세. 본 과제에 성능 요구 없음.
- **FastAPI (Python)**: 자동 문서화·타입 검증 강점. 그러나 프론트(TS)와 타입 공유 불가 + Python 스택 전환 비용. B2B 내러티브엔 유리하나 일정 리스크 큼.
- **Hono (또는 Next.js API Routes)**: 가장 빠른 개발 속도. 단점: 프론트·백엔드 분리가 약해져 "콘텐츠 서비스 + 파트너 B2B 서비스" 내러티브가 흐려짐.
- **NestJS 10**: multer CVE 2건 미해결 → 보안 리스크. v11 선택으로 회피.
