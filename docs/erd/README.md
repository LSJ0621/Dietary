# ERD — 데이터 모델 단일 관리 문서

이 폴더는 SweetBook의 엔티티·필드·제약·관계를 단일 관리한다. PRD는 사용자 플로우, ADR은 기술 선택 근거, spec은 파트너 계약을 다루며, 여기는 **데이터 모델**만 다룬다.

---

## 1. 문서 역할 분리

| 폴더 | 역할 | 대표 질문 |
|------|------|---------|
| [prd/](../prd/README.md) | 사용자 시나리오·FR·엣지 케이스·화면 | "유저는 이걸로 뭘 하는가" |
| [adr/](../adr/README.md) | 기술·아키텍처 결정과 근거 | "왜 이 스택·방식을 골랐는가" |
| [spec/](../spec/) | 파트너 계약 수준의 외부 스펙 (manifest 등) | "파트너가 받는 데이터 모양" |
| **erd/** | **엔티티·필드·제약·관계 단일 정의** | "DB에 어떤 모양으로 저장되는가" |

---

## 2. 전체 ERD

```mermaid
erDiagram
    Project ||--o{ DailyEntry : "contains"
    Project ||--o{ Order : "has"
    DailyEntry ||--o{ Meal : "includes"

    Project {
        string id PK
        string name
        date startDate
        date endDate
        ProjectStatus status
        string coverImagePath "nullable"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt "nullable"
    }

    DailyEntry {
        string id PK
        string projectId FK
        date date
        float weight "nullable"
        string reflection "nullable"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt "nullable"
    }

    Meal {
        string id PK
        string dailyEntryId FK
        MealSlot slot
        string foodName "nullable"
        string imagePath "nullable"
        float carbs "nullable"
        float protein "nullable"
        float fat "nullable"
        float calories "nullable"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt "nullable"
    }

    Order {
        string id PK
        string projectId FK
        date rangeStart
        date rangeEnd
        int quantity
        OrderStatus status
        datetime processingAt "nullable"
        datetime completedAt "nullable"
        datetime cancelledAt "nullable"
        json snapshot
        string lastExportFailureCode "nullable"
        datetime lastExportFailureAt "nullable"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt "nullable"
    }
```

---

## 3. 엔티티 인덱스

| # | 파일 | 엔티티 | 한줄 설명 |
|---|------|-------|---------|
| 01 | [01-project.md](./01-project.md) | `Project` | 다이어트 여정 컨테이너, 활성 상태는 동시 1개만 유일 |
| 02 | [02-daily-entry.md](./02-daily-entry.md) | `DailyEntry` | 프로젝트 기간 내 하루 1건, 체중·회고 + 끼니의 부모 |
| 03 | [03-meal.md](./03-meal.md) | `Meal` | 아침·점심·저녁·간식 4슬롯 정규화 (`DailyEntry` 1:N) |
| 04 | [04-order.md](./04-order.md) | `Order` | 책 주문 — 스냅샷 JSON 박제 + 상태 머신 |
| 99 | [99-design-notes.md](./99-design-notes.md) | — | 설계 결정 기록 (Meal 정규화·Soft delete·스냅샷 불변성) |

---

## 4. 공통 설계 원칙

PRD README §4에서 "데이터 모델 공통 규칙은 ERD에서 단일 관리"로 링크하는 목적지.

### 4.1 ID 형식

모든 엔티티: `String @id @default(cuid())`

- **왜 cuid?** Prisma 공식 지원 생성기. URL에 안전(하이픈 없음), 생성 순서대로 대략 정렬 가능. 단독 유저 전제라 UUID v4 수준의 충돌 방지 여유는 불필요.
- **왜 증가 Int 아닌가?** 스냅샷 JSON·manifest에 노출되는 식별자가 증가 ID면 주문 규모가 외부로 추정됨. B2B 파트너 시뮬레이션 내러티브에 약함.

### 4.2 타임스탬프

전 엔티티 공통:

- `createdAt DateTime @default(now())`
- `updatedAt DateTime @updatedAt`

DB 저장은 UTC, 표시는 프론트에서 KST 변환.

### 4.3 Soft delete

모든 엔티티에 `deletedAt DateTime?` 부여.

**전면 적용 이유**
- 주문 스냅샷(`Order.snapshot`)이 원본 `DailyEntry`·`Meal`의 이미지 경로를 참조한다. 원본 물리 삭제 시 경로가 깨지므로 Soft delete가 **스냅샷 불변성(ADR-0005)의 구조적 전제**.
- 단일 유저 서비스라 실수 삭제의 비용이 곧 유저 비용. 복구 여지를 남긴다.

**cascade 규칙**
- 부모(Project) soft delete → 자식(DailyEntry·Order)에 **동일 `deletedAt` 타임스탬프**를 Service 계층에서 공유 부여. 타임스탬프가 같으면 "한 번에 사라진 그룹"으로 간주 → 복구 시에도 동일 타임스탬프 기준으로 되돌린다.
- 동일 정책이 적용되는 부분 cascade 케이스: ① `DailyEntry` 단건 삭제 시 자식 `Meal`에 동일 `deletedAt` 부여 ② 프로젝트 기간 축소(FR-L1-P08, [erd/01-project.md §5.3](./01-project.md#53-service-계층-검증-db로-강제-불가))로 잘려나가는 `DailyEntry`+`Meal`에 동일 `deletedAt` 부여.
- 복구 UI는 Post-MVP ([99-post-mvp §2.6](../prd/99-post-mvp.md)). 컬럼은 MVP부터 보유해야 후속 복구 기능이 스키마 변경 없이 붙는다.

**외래키 동작**: 전 관계에서 `ON DELETE RESTRICT`. Soft delete 전제이므로 hard delete는 발생하지 않음. 부모가 살아있고 자식이 soft delete된 상태는 허용.

### 4.4 nullable 정책

| 구분 | 예시 | 이유 |
|------|------|------|
| 사용자 입력 **선택** 필드 → nullable | `weight`, `reflection`, `foodName`, `imagePath`, macro 4종, `coverImagePath` | 하루 한 번 몰아쓰는 일기 스타일에서 일부 비워두기 허용 (FR-L1-D06) |
| 시스템 관리 필드 → NOT NULL | `id`, FK, `status`, 타임스탬프 3종 | 데이터 일관성 보장 |
| 상태 전이 타임스탬프 → nullable | `processingAt`, `completedAt`, `cancelledAt` | "아직 일어나지 않은 사건"을 NULL로 표현 |

### 4.5 인덱싱 전략

- **외래키**: Prisma 기본 자동 인덱스
- **`(status, deletedAt)` 복합 인덱스**: 관리자·유저 목록 필터가 항상 이 둘을 함께 탐침
- **Project 활성 유일성** — 부분 유니크 인덱스 (PRD FR-L1-P02)

  ```sql
  CREATE UNIQUE INDEX project_active_unique
    ON "Project" (status)
    WHERE status = 'active' AND "deletedAt" IS NULL;
  ```

- **Order 처리 미완 유일성** — 부분 유니크 인덱스 ([04-order.md §5.1](./04-order.md))

---

## 5. DB 환경 제약

| 항목 | 값 |
|------|-----|
| DB | PostgreSQL 17 (alpine) |
| 스키마명 | `sweetbook` |
| 인코딩 | UTF-8 |
| 포트 | 5432 |
| Docker 이미지 | `postgres:17-alpine` |

선택 근거 상세: [ADR-0003](../adr/0003-database-postgresql.md).
