# ADR-0002: ORM으로 Prisma 6.17 선택

- **상태**: Accepted
- **작성일**: 2026-04-24

## Context

데이터 모델 특성:

- ~~`DailyEntry.meals`는 끼니 4종(breakfast·lunch·dinner·snack) 중첩 JSON 필드~~ **[현재 변경됨 — 아래 Update 주석 참조]**
- `Order.snapshot`은 manifest 스키마 기반 JSON 박제
- 나머지는 단순 관계형 (`Project 1:N DailyEntry`, `Project 1:N Order`)
- 마이그레이션을 DB와 동기화할 도구 필요
- 팀원 없는 단독 과제라 "스키마와 타입의 단일 진실의 원천"이 있으면 유지보수 비용 절감

> **Update (2026-04-24)**: 본 ADR의 `DailyEntry.meals` 중첩 JSON 전제는 이후 재검토되어, Meal을 **별도 엔티티로 정규화**하는 것으로 모델이 변경됐다. 결정 근거와 트레이드오프는 [erd/99-design-notes.md §1](../erd/99-design-notes.md) 참조. 본 ADR의 Prisma 선택 자체는 유효하며, "JSON 필드"로 언급된 곳은 현재 `Order.snapshot`만 해당한다.

## Decision

**Prisma 6.17.0 채택.**

## Consequences

**긍정**
- `schema.prisma` 파일 하나에서 DB 구조·타입·클라이언트가 자동 생성 → AI가 스키마만 보고 정확한 쿼리 코드 생성 가능 (바이브코딩 효율↑)
- `include`·`select` 조합에 따라 **반환 타입이 동적으로 추론**됨 → 런타임 에러 사전 차단
- JSON 필드(`meals`·`snapshot`) 타입 정의·직렬화를 Prisma가 처리
- 마이그레이션(`prisma migrate`)이 매우 안정적 → 5일 일정에 DB 트러블슈팅 리스크 최소
- Prisma 6.16부터 **Rust-free 아키텍처**가 GA → 차세대 성능 개선을 안정 버전에서 이미 누림

**부정**
- NestJS 공식 모듈이 없음 → `PrismaService`를 직접 구현해야 함 (단, 10분 분량의 표준 패턴)
- 복잡한 동적 쿼리는 TypeORM의 QueryBuilder만큼 유연하지 않음 — 본 과제 범위에선 해당 없음

## Alternatives considered

- **Prisma 7.4.2 (최신)**: Rust-free 장점 동일. 그러나 2026-01 출시 이후 **메모리 소비 회귀**(GitHub issue #29331, NodeJS 크래시 사례), **쿼리 성능 regression**(#28845, #28794) 등 미해결 이슈 다수. 5일 일정에 디버깅 시간 투입 리스크 큼. 특별한 이득(기능) 없음.
- **TypeORM**: NestJS 공식 통합(`@nestjs/typeorm`) 제공. 그러나 `relations: ['entries']`가 **문자열 기반**이라 타입 추론 약함. 마이그레이션·`synchronize: true` 관련 사고가 흔함. 최근 유지보수 속도 느림.
- **Drizzle ORM**: SQL-first 접근·경량. 학습 데이터·커뮤니티 성숙도에서 Prisma에 열세. 5일 안에 패턴 익히기 리스크.
- **Raw SQL + pg 드라이버**: 타입 안전성 직접 관리 비용 과다. 본 과제에 어울리지 않음.
