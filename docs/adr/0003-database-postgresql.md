# ADR-0003: 데이터베이스로 PostgreSQL 17 선택

- **상태**: Accepted
- **작성일**: 2026-04-24

## Context

데이터 요구 특성:

- ~~`DailyEntry.meals` — 중첩 JSON 구조 (끼니 4종)~~ **[현재 변경됨 — 아래 Update 주석 참조]**
- `Order.snapshot` — manifest 스키마 기반 JSON 박제 (조회만, 쿼리 X)
- 나머지는 표준 관계형 (외래 키·제약·유니크)
- **활성 프로젝트 유일성** (`Project.status = 'active'`이 최대 1개) → 부분 인덱스로 강제 가능하면 이상적
- 단독 유저·단독 인스턴스 → 동시성·수평 확장 고려 불필요

> **Update (2026-04-24)**: 위에서 언급한 `DailyEntry.meals` 중첩 JSON 전제는 이후 재검토되어 Meal을 **별도 엔티티로 정규화**하는 것으로 변경됐다([erd/99-design-notes.md §1](../erd/99-design-notes.md)). PostgreSQL 선택의 다른 근거(JSONB for `Order.snapshot`, 부분 인덱스, Prisma 궁합 등)는 모두 그대로 유효하다.

제약:
- Docker Compose 1회 실행 요건 → DB도 컨테이너로 포함
- 과제 성능 요구 없음 (수십 개 주문·수백 개 DailyEntry 규모)

## Decision

**PostgreSQL 17.x 채택** (Docker 이미지: `postgres:17-alpine`).

## Consequences

**긍정**
- **JSONB 타입**이 `meals`·`snapshot`에 최적 — 인덱스·쿼리·저장 효율 모두 우수
- **부분 인덱스**(`CREATE UNIQUE INDEX ... WHERE status = 'active'`) 로 활성 프로젝트 유일성을 DB 레벨에서 강제 가능
- Prisma가 PostgreSQL을 1급 타깃으로 지원 (JSON·enum·마이그레이션 모두 풍부)
- 2029년까지 커뮤니티 지원 → 과제 시연·면접 기간에 안정
- Alpine 이미지가 경량 (~80MB) → `docker-compose up` 속도 빠름

**부정**
- SQLite 대비 컨테이너 1개 추가 → docker-compose 설정 약간 복잡
- 단순 CRUD에 비해 오버스펙이라고 볼 수도 있음 (그러나 B2B 내러티브엔 부합)

## Alternatives considered

- **PostgreSQL 18.3 (최신)**: `io_uring` 기반 비동기 I/O, 백그라운드 워커 I/O, UUIDv7 등 핵심 변경 다수. 안정성은 있으나 **디버깅 시 정보 부족·AI 학습 데이터 얕음**. 본 과제엔 성능 이득이 체감되지 않고 리스크만 존재.
- **SQLite**: 파일 1개, 컨테이너 불필요 → 가장 간단. 단점:
  - JSONB 없음 (JSON1 확장은 있으나 Prisma 지원 미흡)
  - 부분 유니크 인덱스 문법 제약
  - **"B2B 파트너 서비스" 내러티브에 약함** — 실제 B2B 서비스가 SQLite를 프로덕션에 쓰는 경우 희박
  - 일정이 매우 촉박해지면 fallback 후보로 유지
- **MySQL/MariaDB**: JSON 지원 있으나 PostgreSQL 대비 Prisma와의 궁합·기능 성숙도에서 열세.
- **MongoDB**: 관계형 제약·상태 머신 로직에 불리. 본 도메인과 상성 나쁨.
