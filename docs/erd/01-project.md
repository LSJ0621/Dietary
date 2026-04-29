# ERD 01 — Project

- **관련 PRD**: [prd/01-project.md](../prd/01-project.md)
- **공통 규칙**: [README §4](./README.md#4-공통-설계-원칙) (ID·타임스탬프·Soft delete·nullable·인덱싱)

---

## 1. 개요

다이어트 여정 컨테이너. 특정 기간 동안의 기록과 주문이 귀속되는 최상위 엔티티. 활성(`active`) 상태는 동시 1개만 존재한다.

---

## 2. 필드

| 필드 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `String` | PK, `@default(cuid())` | 식별자 (공통 규칙 §4.1) |
| `name` | `String` | NOT NULL | 프로젝트 이름 ("2026 봄 다이어트" 등) |
| `startDate` | `Date` | NOT NULL | 여정 시작일 |
| `endDate` | `Date` | NOT NULL, `>= startDate` | 여정 종료일 |
| `status` | `ProjectStatus` | NOT NULL, 기본값 `active` | 활성·종료 상태 |
| `coverImagePath` | `String?` | nullable | 표지 이미지 경로. 미업로드 시 `null` |
| `createdAt` | `DateTime` | NOT NULL, `@default(now())` | 공통 규칙 §4.2 |
| `updatedAt` | `DateTime` | NOT NULL, `@updatedAt` | 공통 규칙 §4.2 |
| `deletedAt` | `DateTime?` | nullable | Soft delete 타임스탬프 (공통 규칙 §4.3) |

### 2.1 Enum

```prisma
enum ProjectStatus {
  active      // 진행 중
  completed   // 종료됨 (종료일 도달 또는 수동 종료)
}
```

---

## 3. Prisma 모델 예시

```prisma
model Project {
  id             String        @id @default(cuid())
  name           String
  startDate      DateTime      @db.Date
  endDate        DateTime      @db.Date
  status         ProjectStatus @default(active)
  coverImagePath String?
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt
  deletedAt      DateTime?

  dailyEntries   DailyEntry[]
  orders         Order[]

  @@index([status, deletedAt])
}
```

> 부분 유니크 인덱스(§5.2)는 Prisma의 `@@unique`로 표현 불가능하므로 **raw SQL 마이그레이션**으로 추가한다.

---

## 4. 관계

| 관계 | 대상 | 방향 | 비고 |
|------|------|------|------|
| 1:N | [`DailyEntry`](./02-daily-entry.md) | Project가 부모 | 프로젝트 기간 내 날짜별 기록 |
| 1:N | [`Order`](./04-order.md) | Project가 부모 | 하나의 프로젝트에서 여러 주문 가능 (FR-L2-O04 Post-MVP 확장) |

cascade는 공통 규칙 §4.3에 따라 Service 계층에서 동일 `deletedAt` 타임스탬프 공유로 구현.

---

## 5. 제약

### 5.1 컬럼 레벨

- `CHECK (endDate >= startDate)` — 기간 역전 방지

### 5.2 활성 프로젝트 유일성 (FR-L1-P02)

**부분 유니크 인덱스**로 DB 레벨에서 강제. 애플리케이션 경쟁 조건이 발생해도 DB가 최종 방어선.

```sql
CREATE UNIQUE INDEX project_active_unique
  ON "Project" (status)
  WHERE status = 'active' AND "deletedAt" IS NULL;
```

**왜 DB 레벨인가?** Service 계층 검증만 있으면 동시 요청 2건이 "활성 없음 확인 → 생성"을 동시에 타면 중복이 생긴다. 단일 유저라 실제 확률은 낮지만, 제약을 DB에 못박아두면 Service 코드의 검증 로직이 버그가 있어도 데이터가 깨지지 않는다.

### 5.3 Service 계층 검증 (DB로 강제 불가)

- **프로젝트 기간 축소 시 기록 함께 삭제** (FR-L1-P08): 편집 요청의 새 `startDate`·`endDate` 범위 밖에 `DailyEntry`(soft delete 제외)가 1건 이상 존재하면 1차 응답으로 `RANGE_SHRINK_ORPHANS_RECORDS(422)` + 영향 정보(`affectedEntryCount`/`affectedDates`) 반환. 클라이언트가 사용자 확인을 받은 뒤 본문에 `confirmShrinkDeletes: true`를 실어 재호출하면 잘려나가는 `DailyEntry` 및 자식 `Meal`을 cascade soft delete([README §4.3](./README.md#43-soft-delete) 부모/자식 동일 `deletedAt` 정책 — daily-entry 단건 삭제 케이스와 동일 적용)하면서 프로젝트 기간을 갱신한다. soft delete·기간 갱신은 한 트랜잭션으로 묶어 원자성을 보장한다.
- **표지 이미지 덮어쓰기 금지** (FR-L1-P07): 새 표지 업로드는 새 파일명으로 저장. 이미 박제된 주문 스냅샷이 기존 `coverImagePath`를 참조하므로 원본을 덮으면 과거 주문의 책 표지가 깨진다 (ADR-0005 스냅샷 불변성, ERD `03-meal.md §4.2`와 동일 원칙).

---

## 6. 상태 전이

| from | to | 조건 | 비고 |
|------|----|----|------|
| `active` | `completed` | 종료일 도달 또는 수동 종료 | Service 계층에서 전이, `endDate`는 불변 |
| `completed` | `active` | — | 허용 안 함 (종료 후 되살리기 불가) |

---

## 7. 참조

- PRD 기능 요구사항: [prd/01-project.md §3](../prd/01-project.md)
- 활성 유일성 강제 배경: [99-design-notes §4](./99-design-notes.md)
- 표지 이미지 박제·변환 체인: [erd/04-order.md §3](./04-order.md), [spec/manifest-schema.md §5](../spec/manifest-schema.md)
