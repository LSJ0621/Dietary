# ERD 04 — Order

- **관련 PRD**: [prd/05-order.md](../prd/05-order.md), [prd/06-admin.md](../prd/06-admin.md), [prd/07-export.md](../prd/07-export.md)
- **관련 ADR**: [ADR-0005 스냅샷 정책](../adr/0005-order-snapshot-policy.md), [ADR-0006 ZIP 포맷](../adr/0006-export-format-zip.md)
- **관련 spec**: [spec/manifest-schema.md](../spec/manifest-schema.md)
- **공통 규칙**: [README §4](./README.md#4-공통-설계-원칙)

---

## 1. 개요

유저가 프로젝트 단위로 "책 만들기"를 요청한 결과. 주문 시점의 콘텐츠를 `snapshot` JSON에 박제하므로 이후 원본 편집의 영향을 받지 않는다. 상태 머신 `pending → processing → completed` / `pending → cancelled`를 갖는다.

**상태와 스냅샷의 관계**: 스냅샷에는 **콘텐츠만** 박제되고, 상태 전이 타임스탬프는 Order 본체 컬럼으로만 관리된다. 이 분리로 "스냅샷 불변성"과 "상태 자유 진행"이 구조적으로 양립한다 (ADR-0005).

---

## 2. 필드

| 필드 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `String` | PK, `@default(cuid())` | 식별자 (manifest·ZIP 파일명에 노출) |
| `projectId` | `String` | FK → `Project.id`, NOT NULL | 소속 프로젝트 |
| `rangeStart` | `Date` | NOT NULL | 주문 대상 구간 시작일 |
| `rangeEnd` | `Date` | NOT NULL, `>= rangeStart` | 주문 대상 구간 종료일 |
| `quantity` | `Int` | NOT NULL, 기본값 `1`, `>= 1` | 주문 권수. **본체 컬럼**(snapshot 외부) — ADR-0005 보존 (§3.1). 사용자가 다이얼로그에서 입력한 자연수 |
| `status` | `OrderStatus` | NOT NULL, 기본값 `pending` | 상태 머신 |
| `processingAt` | `DateTime?` | nullable | `processing` 전이 시점 |
| `completedAt` | `DateTime?` | nullable | `completed` 전이 시점 |
| `cancelledAt` | `DateTime?` | nullable | `cancelled` 전이 시점 |
| `snapshot` | `Json` | NOT NULL | 주문 시점 콘텐츠 박제 (§3) |
| `lastExportFailureCode` | `String?` | nullable | 가장 최근 일괄 ZIP 추출(`POST /admin/orders/batch/export`)에서 실패한 경우의 ErrorCode 문자열. 성공 시 NULL 리셋. **0.4 신규** |
| `lastExportFailureAt` | `DateTime?` | nullable | 위 실패 발생 시각. 성공 시 NULL 리셋. **0.4 신규** |
| `createdAt` | `DateTime` | NOT NULL, `@default(now())` | |
| `updatedAt` | `DateTime` | NOT NULL, `@updatedAt` | |
| `deletedAt` | `DateTime?` | nullable | Soft delete. 이미 전달된 주문의 숨김 의미 — [99-design-notes §2.3](./99-design-notes.md) |

> **`lastExportFailure*` 두 컬럼**: 일괄 ZIP 추출의 부분 성공 정책(API 07 §2)에서 실패한 주문을 영구 추적하기 위한 메타. ADR-0005(스냅샷 불변)에 영향 없음 — `snapshot` 컬럼은 그대로 변경 X. 이 두 필드만 마이그레이션으로 추가됨(`20260429180000_add_export_failure_tracking`).

### 2.1 Enum

```prisma
enum OrderStatus {
  pending      // 접수
  processing   // 처리 중 (익스포트됨)
  completed    // 완료
  cancelled    // 취소 (pending에서만 도달 가능)
}
```

### 2.2 snapshot을 `Json`으로 받는 이유

- spec([manifest-schema.md](../spec/manifest-schema.md))이 이미 스키마를 문서화했으므로 DB 단에선 **투명 박제**가 목적. Prisma가 제공하는 강타입 재선언은 중복 관리를 낳는다.
- TypeScript 타입은 `shared/types/order-snapshot.ts`(가정) 같은 곳에 별도 선언하고, Service 계층이 저장·조회 시 캐스팅. Prisma `Json` 타입은 백엔드·프론트에서 그 타입으로 단언하면 된다.
- PostgreSQL 저장은 **JSONB** (ADR-0003 §Consequences). Prisma `Json`이 자동으로 JSONB 매핑.

---

## 3. `snapshot` JSON 스키마

**전체 스키마는 [spec/manifest-schema.md](../spec/manifest-schema.md)에서 단일 관리**한다. 아래는 ERD 관점의 구조 요약(트리)과 **포함·제외 규칙**·**manifest와의 필드명 매핑**만.

```
snapshot
├── orderMetadata
│   ├── createdAt            // ISO 8601, 주문 생성 시각 (상태 전이 타임스탬프 아님 — §3.1 예외 참조)
│   ├── projectId
│   ├── projectName
│   ├── projectPeriod        // { startDate, endDate } — Project 전체 기간
│   └── orderRange           // { startDate, endDate } — 주문 대상 구간 (부분 가능)
├── bookStructure            // 페이지 구성 요약
├── cover
│   ├── title
│   ├── period               // "YYYY.MM.DD ~ YYYY.MM.DD" 형식 문자열
│   ├── coverSourcePath      // 서버 원본 경로. MVP에선 null (manifest의 coverImagePath에 대응)
│   ├── startWeight
│   └── endWeight
├── dailyPages[]             // 구간 내 DailyEntry를 날짜순 박제
│   ├── date
│   ├── weight
│   ├── reflection
│   └── meals                // 객체형, 4슬롯 고정 키. 비어있는 슬롯은 null
│       ├── breakfast        // { photoSourcePath, description, carbs, protein, fat, calories } 또는 null
│       ├── lunch            // 동일 구조
│       ├── dinner           // 동일 구조
│       └── snack            // 동일 구조
└── summary                  // 주문 시점 계산 통계 (ADR-0005 §Decision)
    ├── totalRecordedDays
    ├── averageCalories
    ├── averageMacros        // { carbs, protein, fat }
    ├── weightChange         // endWeight - startWeight
    └── weightSeries[]       // [{ date, weight }] — 체중 시계열
```

> **구조 일관 원칙**: `meals`를 객체형(4슬롯 고정 키)으로 유지하는 이유는 manifest 구조와 **1:1 매핑**(FR-L3-E03)하기 위함. 익스포트 변환은 "이미지 경로 필드의 이름·값 치환"만 수행한다.  
> **DB Meal 테이블과의 관계**: Prisma `Meal`은 정규화된 별도 엔티티([03-meal.md](./03-meal.md))이며, snapshot 생성 시 Service가 `slot` 기준으로 그루핑하고 **키 이름을 치환**해 객체형 JSON으로 직렬화한다.

#### DB 컬럼 ↔ snapshot 키 ↔ manifest 키 대응 (Service 직렬화 책임)

| DB 컬럼 | snapshot 키 | manifest 키 | 변환 |
|---|---|---|---|
| `Order.rangeStart` | `orderMetadata.orderRange.startDate` | 동일 | 키명 치환 |
| `Order.rangeEnd` | `orderMetadata.orderRange.endDate` | 동일 | 키명 치환 |
| `Order.createdAt` | `orderMetadata.createdAt` | 동일 | 패스스루 (§3.1 예외 화이트리스트) |
| `Order.projectId` | `orderMetadata.projectId` | 동일 | 값 복제 — FK가 아니라 **서버 내부 식별자 참조** |
| `Project.name` | `orderMetadata.projectName` · `cover.title` | 동일 | 값 복제 |
| `Project.startDate`·`endDate` | `orderMetadata.projectPeriod.{startDate,endDate}` | 동일 | 값 복제 |
| `Project.coverImagePath` | `cover.coverSourcePath` | `cover.coverImagePath` | 값 복제 + 키명·값 치환 (MVP에선 null) |
| `DailyEntry.date`·`weight`·`reflection` | `dailyPages[].{date,weight,reflection}` | 동일 | 패스스루 |
| `Meal.foodName` | `dailyPages[].meals.{slot}.description` | 동일 | 키명 치환 |
| `Meal.imagePath` | `dailyPages[].meals.{slot}.photoSourcePath` | `dailyPages[].meals.{slot}.photoPath` | 키명·값 치환 (§3.2) |
| `Meal.carbs`·`protein`·`fat`·`calories` | 동일 이름 그대로 | 동일 | 패스스루 |
| (계산값) | `cover.startWeight`·`endWeight`, `summary.*` | 동일 | 주문 생성 시점 Service 집계 후 박제 (ADR-0005) |

- **변환은 전부 Service 계층 책임**. Prisma 수준에선 `snapshot`이 불투명 `Json`이라 DB가 스키마를 검증하지 않는다.
- **FK가 아닌 "값 복제"의 의미**: Project·DailyEntry·Meal은 외래키 관계가 아니라 주문 생성 시점에 **속성값만 복사**된다. 이후 원본이 수정·삭제되어도 snapshot은 불변 (ADR-0005 "이미지는 경로 박제", 본 문서 §6 "FK 없음").
- **snapshot에 들어가는 `projectId`는 조회 편의용 식별자**. 파트너가 역추적하거나 서버 내부에서 Order→Project 점프할 때 쓰는 문자열. DB의 Order.projectId 컬럼(진짜 FK)과 값은 같지만 **역할이 다르다**.

### 3.1 snapshot에 절대 포함되지 않는 것

| 항목 | 이유 |
|------|------|
| `status` | 파트너에게 상태 비노출 — ADR-0006 §Decision, [prd/07-export.md](../prd/07-export.md) "상태 정보 비노출 원칙" |
| `processingAt` / `completedAt` / `cancelledAt` | 상태 전이 타임스탬프는 본체 컬럼에서만 관리. 스냅샷에 들어가면 불변성 원칙과 충돌 |
| `deletedAt` | 동일 이유 |
| `quantity` | 책 콘텐츠가 아니라 **주문 처리 메타** — 본체 컬럼에서 관리 (manifest에는 본체에서 별도 주입). [ADR-0007](../adr/0007-order-quantity-as-body-column.md) |

**예외 — `orderMetadata.createdAt` 허용 근거**: `createdAt`은 **레코드 생성 시각** 메타이며 상태 진입 타임스탬프(`pending` 도달 시점)가 **아니다**. 상태 머신은 "이미 생성된 주문이 어떤 진행 단계에 있는가"를 다루는 영역이고, `createdAt`은 그 이전 계층(레코드 탄생) 정보. 따라서 파트너 참고 메타로 노출해도 "상태 비노출" 원칙과 충돌하지 않는다 ([spec §3 "상태 정보 없음"](../spec/manifest-schema.md) · [99-design-notes §3](./99-design-notes.md) 참조).

**예외 화이트리스트 (엄격)**: 본 예외는 **`orderMetadata.createdAt` 단일 필드에만** 적용된다. `updatedAt`·`deletedAt`·상태 전이 타임스탬프 3종(`processingAt`·`completedAt`·`cancelledAt`)은 위 표대로 **전부 불허**. 신규 "시간 관련 필드"를 snapshot에 넣고 싶어진다면 "상태 진입 타임스탬프인가"를 기준으로 재검토할 것 — 이 예외 규칙을 타고 들어오려 하지 말 것.

### 3.2 이미지 경로 이중 표현 + 필드명 매핑

snapshot(DB 박제)과 manifest(파트너 전달)는 **경로 값의 의미와 필드명이 모두 다르다**. 이름만 봐도 레이어를 구분할 수 있게 `*SourcePath`(서버 원본) vs `*Path`(ZIP 상대)로 명명.

| snapshot (서버 원본) | manifest (ZIP 상대) | 변환 예시 |
|---|---|---|
| `cover.coverSourcePath` | `cover.coverImagePath` | `data/images/covers/abc.jpg` → `images/cover.jpg` |
| `dailyPages[].meals.{slot}.photoSourcePath` | `dailyPages[].meals.{slot}.photoPath` | `data/images/xyz.jpg` → `images/2026-02-01-breakfast.jpg` |

- 변환 절차 상세는 [spec §5](../spec/manifest-schema.md) 참조. 익스포트 서비스가 파일 복사와 경로 치환을 책임진다.
- **왜 이중 표현인가?** snapshot은 서버 내부 용도(원본 파일 추적), manifest는 파트너 전달용(ZIP 내 상대 참조). 한쪽 경로만 유지하면 익스포트마다 역변환이 필요하거나, 박제된 원본 경로를 잃는다.
- **왜 이름까지 다르게?** 동일 이름(`photoPath`)을 쓰면 같은 필드에 두 가지 의미(서버 vs ZIP)가 레이어별로 공존 → 코드 리뷰·디버깅 시 "이 경로가 지금 어느 레이어인가"를 이름만으로 판단할 수 없다. 접미사 `Source`로 레이어 구분을 이름에 인코딩.
- **경로 외 필드는 패스스루**: `description`·매크로 4종·`weight`·`reflection`·`date` 등 나머지 필드는 snapshot과 manifest에서 이름·값 **동일**. 변환 대상은 실질적으로 이미지 경로 2종뿐.

---

## 4. Prisma 모델 예시

```prisma
model Order {
  id                    String      @id @default(cuid())
  projectId             String
  rangeStart            DateTime    @db.Date
  rangeEnd              DateTime    @db.Date
  quantity              Int         @default(1)
  status                OrderStatus @default(pending)
  processingAt          DateTime?
  completedAt           DateTime?
  cancelledAt           DateTime?
  snapshot              Json
  lastExportFailureCode String?
  lastExportFailureAt   DateTime?
  createdAt             DateTime    @default(now())
  updatedAt             DateTime    @updatedAt
  deletedAt             DateTime?

  project Project @relation(fields: [projectId], references: [id], onDelete: Restrict)

  @@index([projectId, status, deletedAt])
}
```

---

## 5. 제약

### 5.1 처리 미완 주문 유일성 (FR-L2-O04)

프로젝트당 **`pending` 또는 `processing` 상태의 주문은 동시에 1개**. `completed`·`cancelled`는 제약에서 제외되어 재주문 허용 (선물용·재인쇄 시나리오).

```sql
CREATE UNIQUE INDEX order_active_unique
  ON "Order" ("projectId")
  WHERE status IN ('pending', 'processing') AND "deletedAt" IS NULL;
```

> **MVP 단순화 옵션**: "프로젝트 1개 = 책 1권" 정책을 채택하면 `WHERE status != 'cancelled' AND "deletedAt" IS NULL`로 축소. 선택지는 [99-post-mvp §2.4](../prd/99-post-mvp.md).

### 5.2 상태 전이 매트릭스 (PRD 05·06이 링크하는 단일 관리 지점)

| from \ to | `pending` | `processing` | `completed` | `cancelled` |
|-----------|-----------|--------------|-------------|-------------|
| `pending` | — | ✅ `processingAt = now()` | ❌ | ✅ `cancelledAt = now()` |
| `processing` | ❌ | — | ✅ `completedAt = now()` | ❌ (FR-L2-S03) |
| `completed` | ❌ | ❌ | — | ❌ |
| `cancelled` | ❌ | ❌ | ❌ | — |

**핵심 규칙**
- `pending`에서만 분기(처리 시작 또는 취소).
- 처리 시작 이후에는 **완료만** 가능. 취소 불가 (파트너가 이미 인쇄 준비 시작).
- 완료·취소는 **종결 상태**. 어떤 방향으로도 전이 불가.
- 각 전이 시 해당 `XxxAt` 컬럼을 기록, 기존 값은 덮어쓰지 않음 (NULL → now() 한 번).

### 5.3 컬럼 레벨

- `CHECK (rangeEnd >= rangeStart)` — 구간 역전 방지

### 5.4 Service 계층 검증 (DB로 강제 불가)

| 규칙 | 근거 |
|------|------|
| `rangeStart`·`rangeEnd`가 `Project.startDate` ~ `Project.endDate` 안에 있는지 | FR-L2-O03 |
| 구간 내 하나 이상의 `DailyEntry`가 존재하는지 (빈 주문 방지) | 실질적 책 품질 |
| 상태 전이 규칙 적용 (§5.2 매트릭스) | FR-L2-S01~S04 |

---

## 6. 관계

| 관계 | 대상 | 방향 | 비고 |
|------|------|------|------|
| N:1 | [`Project`](./01-project.md) | Order가 자식 | Project soft delete 시 동일 `deletedAt` 전파 |

`Order`는 `DailyEntry`·`Meal`에 대한 **외래키 관계를 갖지 않는다**. 내용은 `snapshot`에 박제돼 있고 원본 테이블은 자유 편집되므로, FK로 묶으면 스냅샷 불변성 원칙이 깨진다.

---

## 7. 참조

- 스냅샷 결정 근거: [ADR-0005](../adr/0005-order-snapshot-policy.md)
- ZIP 포맷 결정 근거: [ADR-0006](../adr/0006-export-format-zip.md)
- manifest 전체 스키마·파일명 규칙·경로 변환: [spec/manifest-schema.md](../spec/manifest-schema.md)
- 상태 전이 UI: [prd/05-order.md §3.2](../prd/05-order.md), [prd/06-admin.md](../prd/06-admin.md)
- 상태 타임스탬프를 본체에 두는 이유 상세: [99-design-notes §3](./99-design-notes.md)
