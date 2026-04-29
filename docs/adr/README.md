# 아키텍처 결정 기록 (ADR)

이 폴더는 본 프로젝트의 중요한 기술·설계 결정과 그 근거를 기록한다.
포맷은 [Michael Nygard의 ADR 템플릿](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)을 따른다.

## 인덱스

| # | 제목 | 상태 |
|---|------|------|
| [ADR-0001](./0001-backend-nestjs.md) | 백엔드 프레임워크로 NestJS 11 선택 | Accepted |
| [ADR-0002](./0002-orm-prisma.md) | ORM으로 Prisma 6.17 선택 | Accepted |
| [ADR-0003](./0003-database-postgresql.md) | 데이터베이스로 PostgreSQL 17 선택 | Accepted |
| [ADR-0004](./0004-frontend-nextjs.md) | 프론트엔드로 Next.js 15.5 선택 | Accepted |
| [ADR-0005](./0005-order-snapshot-policy.md) | 주문 편집 정책 — 스냅샷 방식 | Accepted |
| [ADR-0006](./0006-export-format-zip.md) | Lv3 익스포트 포맷 — ZIP (manifest.json + images/) | Accepted |
| [ADR-0007](./0007-order-quantity-as-body-column.md) | 주문 수량(quantity)은 Order 본체 컬럼 | Accepted |

## 템플릿

새 ADR은 아래 섹션을 포함한다.

```markdown
# ADR-XXXX: {제목}

- **상태**: Proposed | Accepted | Superseded by ADR-YYYY
- **작성일**: YYYY-MM-DD

## Context
(어떤 상황·제약이 있었고, 무엇을 결정해야 했는가)

## Decision
(무엇을 선택했는가 — 한 문장)

## Consequences
**긍정**
- ...
**부정**
- ...

## Alternatives considered
- 후보 A — 채택 안 한 이유
- 후보 B — 채택 안 한 이유
```

## 상태 정의

- **Proposed**: 논의 중
- **Accepted**: 채택되어 구현에 반영
- **Superseded by ADR-YYYY**: 이후 결정으로 대체됨 (원본은 보존)
