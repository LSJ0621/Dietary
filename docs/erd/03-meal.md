# ERD 03 — Meal

- **관련 PRD**: [prd/02-daily-entry.md](../prd/02-daily-entry.md)
- **공통 규칙**: [README §4](./README.md#4-공통-설계-원칙)
- **정규화 배경**: [99-design-notes §1](./99-design-notes.md)

---

## 1. 개요

`DailyEntry`의 자식. 아침·점심·저녁·간식 4슬롯을 고정하고, 각 슬롯에 음식 사진 1장·음식명·매크로(탄·단·지·칼로리)를 담는다. 하루 · 한 슬롯에 1개만 존재한다.

원래 `DailyEntry.meals`를 JSON 필드로 두려 했으나 **별도 엔티티로 정규화**하는 것으로 변경됐다. 근거는 [99-design-notes §1](./99-design-notes.md).

---

## 2. 필드

| 필드 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `String` | PK, `@default(cuid())` | 식별자 |
| `dailyEntryId` | `String` | FK → `DailyEntry.id`, NOT NULL | 소속 날짜 기록 |
| `slot` | `MealSlot` | NOT NULL | 끼니 슬롯 enum |
| `foodName` | `String?` | nullable | 음식명 ("김치볶음밥" 등) |
| `imagePath` | `String?` | nullable | 사진 파일 경로 (서버 로컬 파일시스템 기준) |
| `carbs` | `Float?` | nullable | 탄수화물 (g) |
| `protein` | `Float?` | nullable | 단백질 (g) |
| `fat` | `Float?` | nullable | 지방 (g) |
| `calories` | `Float?` | nullable | 칼로리 (kcal) |
| `createdAt` | `DateTime` | NOT NULL, `@default(now())` | |
| `updatedAt` | `DateTime` | NOT NULL, `@updatedAt` | |
| `deletedAt` | `DateTime?` | nullable | Soft delete |

### 2.1 Enum

```prisma
enum MealSlot {
  breakfast
  lunch
  dinner
  snack
}
```

### 2.2 매크로 숫자 타입: 왜 `Float`인가

- 사용자 입력 정밀도는 **소수점 1자리 수준**이 일반적 (예: `탄수화물 15.3g`). Float로 충분하고 표시 단계에서 반올림.
- `Decimal(6,2)`는 금액·과금처럼 누적 오차가 재무 영향을 주는 도메인에서 쓴다. 본 서비스 통계는 "평균 칼로리" 등 **사람 눈으로 읽는 근사값**이라 부동소수점 오차가 UX에 영향 없음.
- Prisma 기본 타입(`Float` → PostgreSQL `double precision`)이라 드라이버·ORM 레이어 호환성도 단순.

---

## 3. Prisma 모델 예시

```prisma
model Meal {
  id           String    @id @default(cuid())
  dailyEntryId String
  slot         MealSlot
  foodName     String?
  imagePath    String?
  carbs        Float?
  protein      Float?
  fat          Float?
  calories     Float?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  deletedAt    DateTime?

  dailyEntry   DailyEntry @relation(fields: [dailyEntryId], references: [id])

  @@index([dailyEntryId, deletedAt])
}
```

> 슬롯 유일성은 부분 유니크 인덱스로 (§4.1).

---

## 4. 제약

### 4.1 슬롯 유일성 (FR-L1-D03)

날짜당 한 슬롯에 1건. Soft delete된 과거 Meal과 새 Meal의 공존을 허용하기 위해 부분 유니크 인덱스.

```sql
CREATE UNIQUE INDEX meal_daily_slot_unique
  ON "Meal" ("dailyEntryId", "slot")
  WHERE "deletedAt" IS NULL;
```

### 4.2 Service 계층 검증

| 규칙 | 근거 | 비고 |
|------|------|------|
| 이미지 파일 존재 검증 | — | 업로드 시점에 서버가 파일 저장 성공을 확인한 뒤에만 `imagePath` 저장. 이후 파일 유실 시 fallback은 [99-post-mvp §3](../prd/99-post-mvp.md) |
| 원본 이미지 **덮어쓰기 금지** | ADR-0005 §Consequences | 주문 스냅샷이 경로로 참조하므로 새 사진은 새 파일로 저장해야 함 |

---

## 5. 관계

| 관계 | 대상 | 방향 | 비고 |
|------|------|------|------|
| N:1 | [`DailyEntry`](./02-daily-entry.md) | Meal이 자식 | DailyEntry soft delete 시 동일 `deletedAt` 전파 |

---

## 6. 참조

- PRD 기능 요구사항: [prd/02-daily-entry.md §3 (FR-L1-D03·D04)](../prd/02-daily-entry.md)
- 정규화 근거: [99-design-notes §1](./99-design-notes.md)
- 이미지 경로의 스냅샷 박제 규약: [ADR-0005](../adr/0005-order-snapshot-policy.md), [spec/manifest-schema.md](../spec/manifest-schema.md)
