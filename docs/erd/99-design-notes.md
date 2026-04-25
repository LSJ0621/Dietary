# ERD 99 — 설계 결정 기록

각 엔티티 문서에서 "자세한 건 99로"로 미뤄둔 설계 결정의 **근거**를 모은 곳. ADR과 역할이 겹치지 않도록, 여기는 **데이터 모델 관점**의 결정만 다룬다. 기술 스택·외부 계약 같은 상위 결정은 `docs/adr/`·`docs/spec/`에 있다.

---

## 1. Meal 엔티티 정규화 — JSON 필드 대신 별도 테이블

**과거 전제**
- 초기 ADR-0002·ADR-0003은 `DailyEntry.meals`를 중첩 JSON 필드로 가정했다. 각 ADR 상단의 "Update (2026-04-24)" 주석이 이 섹션을 가리킨다.

**변경 후 결정**
- Meal은 별도 엔티티로 정규화. `DailyEntry 1:N Meal`, 슬롯은 `MealSlot` enum으로 제한.

**근거 3가지**

1. **검색·필터링**  
   "간식에 등장한 음식 목록", "평균 점심 칼로리" 같은 쿼리가 정규화 테이블에선 단순 `WHERE slot = 'snack'`. JSON 필드면 PostgreSQL JSONB 경로 쿼리(`meals->>'snack'->>'foodName'`)로 가능하나, 인덱스·집계 성능이 떨어지고 쿼리 가독성이 낮다.

2. **이미지 경로 수명주기**  
   이미지는 `Meal.imagePath`로 **개별 참조**된다. 한 슬롯의 사진만 교체하는 편집 시나리오에서, JSON 필드로 두면 전체 JSON을 다시 쓰는 쓰기 증폭이 생긴다. 별도 테이블이면 해당 행만 update.

3. **스냅샷 생성 단순화**  
   주문 시 Meal들을 날짜별로 그루핑해서 snapshot `dailyPages[].meals[]`에 매핑한다. 정규화된 구조가 이 변환을 `GROUP BY` 한 번으로 끝낸다. JSON 필드면 "JSON 파싱 → 변환 → 재직렬화" 라운드트립 필요.

**트레이드오프**  
JOIN 1회 비용이 추가되지만, 본 서비스 규모(프로젝트당 수백 개 DailyEntry · 최대 4×N개 Meal)에서 영향 없음.

---

## 2. Soft delete 전략 — 전 엔티티 적용 + cascade 타임스탬프 공유

### 2.1 전 엔티티 적용 이유

**제1 이유: 스냅샷 무결성**  
`Order.snapshot`은 원본 `Meal.imagePath`를 **경로로만** 참조한다(ADR-0005 §Decision "이미지는 경로 박제"). 원본이 hard delete되면 경로가 깨진다. Soft delete로 원본 행이 DB에 남아있어야 스냅샷이 의미를 유지한다.

**제2 이유: 실수 복구**  
단일 유저 전제 + 로그인 없는 서비스는 실수 삭제의 비용을 유저가 직접 감수한다. 복구 여지를 남기는 것이 서비스 철학과 부합.

### 2.2 cascade 방식: Service 계층 + 동일 타임스탬프 공유

DB 레벨 cascade(`ON DELETE CASCADE`)는 hard delete에만 동작한다. Soft delete를 부모→자식으로 "함께" 내려가려면 Service 계층이 명시적으로 처리.

**핵심 규칙**
- 부모 삭제 시점에 하나의 `deletedAt` 값(예: `2026-04-28T15:23:11Z`)을 생성.
- 부모·자식·손자 모든 행에 같은 값을 부여.
- 복구 시에는 "`deletedAt` = 특정 타임스탬프" 조건으로 함께 되돌린다.

**왜 같은 타임스탬프인가?**  
다른 타임스탬프(예: `now()`을 각각 호출)를 쓰면 "한 번의 삭제로 사라진 그룹"과 "여러 번의 개별 삭제"를 구분할 수 없다. 공유 타임스탬프가 있으면 그룹 복구가 트리비얼.

**3단 전파 경로**

- **Project → DailyEntry → Meal** (3단): Project 삭제 시 자식 DailyEntry뿐 아니라 손자 Meal까지 **동일 `deletedAt`** 전파. Service는 이 3단을 한 트랜잭션에서 처리.
- **Project → Order**: 같은 타임스탬프로 Order도 함께 soft delete. 단 Order의 `snapshot`은 불변이므로 내용은 건드리지 않고 `deletedAt`만 부여 (의미는 §2.3 참조).
- **DailyEntry → Meal** (2단): DailyEntry만 개별 삭제 시 Meal까지 전파. Project는 영향 없음.
- 손자까지 일괄 전파하는 이유: 복구 시 "부모는 살아났는데 손자는 죽어있는 상태"가 생기면 데이터 정합성이 깨진다. 특히 이미지 경로 참조가 단절되어 스냅샷 무결성이 무너짐.

**복구 UI는 Post-MVP**  
컬럼과 타임스탬프 전파 로직은 MVP부터 보유. 복구 경로는 [99-post-mvp §2.6](../prd/99-post-mvp.md). 이 분리로 "후속 복구 기능을 붙일 때 스키마가 그대로"라는 보장이 생긴다.

### 2.3 `Order.deletedAt` — 이미 파트너에게 전달된 주문의 의미

Order는 snapshot 불변 원칙상 "내용"은 변할 수 없다. 그렇다면 `deletedAt`이 찍힌 주문의 의미는 무엇인가?

- **서버 내부 표시용 숨김**: 유저 주문 목록·관리자 테이블에서 제외. 데이터 자체는 DB에 남아 있고 `snapshot`도 그대로.
- **파트너 측에 영향 없음**: 이미 ZIP으로 내보낸 주문은 파트너 시스템에 복사본이 존재. 서버의 `deletedAt`은 파트너와 무관하며, 파트너 측 인쇄·배송을 되돌리지 않는다.
- **복구 가능성 유지**: 실수 취소·삭제한 주문을 후속 복구 기능(Post-MVP §2.6)으로 되살릴 수 있도록 컬럼을 유지.

**취소(status=cancelled)와 삭제(deletedAt)는 서로 다른 개념**
- `cancelled` = 유저가 "이 주문을 처리하지 말아달라"고 의사 표시한 비즈니스 상태. pending 단계에서만 가능.
- `deletedAt` 찍힘 = 서버 내부의 레코드 숨김. 상태와 독립. 완료된 주문도 숨길 수 있고, 숨겨진 주문도 복구 가능.

---

## 3. 상태 타임스탬프를 Order 본체에 두는 이유

스냅샷 불변성(ADR-0005)이 "상태 정보는 스냅샷에 들어가지 않는다"를 요구한다. 그럼 상태 전이 시점은 어디에 기록되는가?

**결정: Order 본체 컬럼** (`processingAt`, `completedAt`, `cancelledAt`)

**대안 비교**
- 상태 전이 이력 테이블(`OrderStatusHistory`)로 분리 → 정규화 관점에선 깔끔하나, 본 과제 규모엔 오버엔지니어링. 3개 상태 각각의 시점만 알면 되고 "중간 이력"이 없음(상태 머신이 단순).
- 스냅샷 안에 포함 → ADR-0005·0006 원칙 위배. 파트너에게 상태 비노출 약속도 깨짐.

**컬럼 3개 nullable로 두는 이유**  
"아직 일어나지 않은 사건"을 NULL로 표현. `pending` 상태의 주문은 세 컬럼 모두 NULL. 각 전이 시 해당 컬럼 한 번만 채워지고, 이후 덮어쓰지 않는다. 이 원칙 덕에 "각 상태에 언제 도달했는지"가 **자연스러운 감사 로그**가 된다.

**`createdAt`과의 경계**  
`createdAt`은 상태 전이 타임스탬프가 **아니다**. 상태 머신(`pending → processing → completed | cancelled`)은 이미 존재하는 주문의 "진행 단계"를 다루고, `createdAt`은 그보다 한 계층 앞인 "레코드 탄생 시각". 따라서 `createdAt`은 파트너에게 노출돼도 "상태 비노출" 원칙과 충돌하지 않으며, `orderMetadata.createdAt`으로 snapshot·manifest 양쪽에 포함된다. 이 구분은 [04-order.md §3.1](./04-order.md) 예외 문단에서도 재진술된다.

---

## 4. 활성 유일성의 이중 방어

`Project.status = 'active'`인 행이 동시 2개 이상 존재해선 안 된다(FR-L1-P02). 이를 **DB와 Service 양쪽에서** 강제.

**DB 레벨**: 부분 유니크 인덱스 (01-project.md §5.2).  
**Service 레벨**: 새 프로젝트 생성 로직이 활성 프로젝트 존재 여부 확인.

**왜 둘 다인가?**
- Service만: 동시 요청 두 건이 "확인→생성"을 인터리빙으로 타면 2개가 생성됨. 단일 유저라 확률은 낮지만 0은 아님.
- DB만: 유니크 제약 위반 에러를 프론트에 그대로 노출하면 UX가 나빠짐("Unique constraint failed on index..." 같은 메시지). Service 검증이 선행해서 **친절한 에러 메시지**를 만든 뒤, DB가 최종 방어선 역할.

동일 원칙을 `Order`의 처리 미완 유일성에도 적용 (04-order.md §5.1).

---

## 5. 참조 무결성 — `ON DELETE RESTRICT`

모든 외래키는 `ON DELETE RESTRICT`로 설정.

**왜 RESTRICT인가?**
- Soft delete 전제이므로 **hard delete는 발생하지 않는다**. RESTRICT가 실무에서 트리거될 일은 없음.
- 하지만 만약 버그·수동 작업으로 hard delete가 발생하면, CASCADE는 자식을 조용히 함께 지워버린다. RESTRICT는 **명시적 실패**를 일으켜 버그를 즉시 드러낸다.
- "안전 장치는 시끄럽게 실패하는 쪽이 낫다."

**예외 없음**  
`Order → Project`, `DailyEntry → Project`, `Meal → DailyEntry` 전부 RESTRICT.

---

## 6. 참조

- Meal 정규화의 ADR 측 Update 주석: [ADR-0002 §Update](../adr/0002-orm-prisma.md), [ADR-0003 §Update](../adr/0003-database-postgresql.md)
- 스냅샷 불변성 원 결정: [ADR-0005](../adr/0005-order-snapshot-policy.md)
- Soft delete 복구 시나리오(Post-MVP): [99-post-mvp §2.6](../prd/99-post-mvp.md)
- 상태 전이 매트릭스: [04-order.md §5.2](./04-order.md)
