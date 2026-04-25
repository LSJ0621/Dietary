# ERD 02 — DailyEntry

- **관련 PRD**: [prd/02-daily-entry.md](../prd/02-daily-entry.md)
- **공통 규칙**: [README §4](./README.md#4-공통-설계-원칙)

---

## 1. 개요

프로젝트 기간 내 특정 **날짜 하나**의 기록. 체중·회고 같은 "하루 단위" 필드를 직접 보유하고, 끼니 4슬롯은 자식 엔티티 [`Meal`](./03-meal.md)로 분리된다. 한 프로젝트 안에서 날짜당 1건만 존재한다.

---

## 2. 필드

| 필드 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `String` | PK, `@default(cuid())` | 식별자 |
| `projectId` | `String` | FK → `Project.id`, NOT NULL | 소속 프로젝트 |
| `date` | `Date` | NOT NULL | 기록 날짜 (프로젝트 기간 내) |
| `weight` | `Float?` | nullable | 당일 체중(kg). 안 잰 날은 NULL |
| `reflection` | `String?` | nullable, `@db.Text` | 하루 회고 1~2줄. 길이 상한은 [99-post-mvp §3](../prd/99-post-mvp.md) |
| `createdAt` | `DateTime` | NOT NULL, `@default(now())` | |
| `updatedAt` | `DateTime` | NOT NULL, `@updatedAt` | |
| `deletedAt` | `DateTime?` | nullable | Soft delete |

---

## 3. Prisma 모델 예시

```prisma
model DailyEntry {
  id          String    @id @default(cuid())
  projectId   String
  date        DateTime  @db.Date
  weight      Float?
  reflection  String?   @db.Text
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  deletedAt   DateTime?

  project     Project   @relation(fields: [projectId], references: [id])
  meals       Meal[]

  @@index([projectId, deletedAt])
}
```

> 날짜당 1건 유니크 제약은 부분 유니크 인덱스로 표현 (§5.1).
>
> **`date` 단독 인덱스 미사용 근거**: 달력 뷰(FR-L1-V01) 월별 조회는 단일 유저 전제에서 `projectId` 범위 스캔 후 `date` 필터링 비용이 무시 가능 수준(연 수백 행). 활성/종료 프로젝트당 최대 ~400행이라 풀스캔에 가까워도 실용상 문제 없음. 규모가 커지면 `@@index([projectId, date])` 추가 검토 (Post-MVP).

---

## 4. 관계

| 관계 | 대상 | 방향 | 비고 |
|------|------|------|------|
| N:1 | [`Project`](./01-project.md) | DailyEntry가 자식 | 프로젝트 삭제 시 동일 `deletedAt` 전파 |
| 1:N | [`Meal`](./03-meal.md) | DailyEntry가 부모 | 끼니 4슬롯, 부분 유니크 |

---

## 5. 제약

### 5.1 날짜당 1건 유일성 (FR-L1-D02)

동일 프로젝트 안에서 날짜 중복 금지. 다만 soft delete된 과거 기록과 새 기록의 날짜 충돌은 허용되어야 하므로 부분 유니크 인덱스를 사용.

```sql
CREATE UNIQUE INDEX daily_entry_project_date_unique
  ON "DailyEntry" ("projectId", "date")
  WHERE "deletedAt" IS NULL;
```

### 5.2 Service 계층 검증 (DB로 강제 불가)

| 규칙 | 근거 | 비고 |
|------|------|------|
| `date`가 `Project.startDate` ~ `Project.endDate` 범위 내 | FR-L1-D07 | 복합 FK로는 검증 불가 → Service 계층에서 생성·수정 시 확인 |
| 전체 빈 기록 저장 거부 (weight·reflection·meals 전부 비어 있으면 저장 X) | FR-L1-D06 | 최소 1개 필드가 값 또는 자식 Meal 1개 이상 보유해야 함 |
| 프로젝트 종료 후에도 편집 허용 여부 | FR-L1-P06 | MVP에선 **종료 후 읽기 전용** 권고 ([99-post-mvp §2.5](../prd/99-post-mvp.md)). 스키마 변경 없이 Service 단에서 플래그만 조정 가능 |

---

## 6. 참조

- PRD 기능 요구사항: [prd/02-daily-entry.md §3](../prd/02-daily-entry.md)
- Meal 정규화 배경: [99-design-notes §1](./99-design-notes.md)
