# Spec — 주문 익스포트 패키지 (ZIP) 스펙

- **문서 버전**: 1.0
- **작성일**: 2026-04-24
- **역할**: 파트너(가상의 스위트북)와의 계약 수준 스펙. ZIP 패키지 내부 구조·`manifest.json` 스키마·파일명 규칙·이미지 경로 변환 규약을 정의한다.
- **선택 근거**: [ADR-0006](../adr/0006-export-format-zip.md)
- **생산 주체**: `Order.snapshot` ([ERD 04 §3](../erd/04-order.md))을 기반으로 익스포트 서비스가 본 스펙에 맞게 직렬화·패키징한다.

---

## 1. ZIP 내부 구조

```
order-{orderId}.zip
├── manifest.json
└── images/
    ├── cover.jpg
    ├── 2026-02-01-breakfast.jpg
    ├── 2026-02-01-lunch.jpg
    └── ...
```

- 최상위에 `manifest.json` 1개와 `images/` 폴더 1개.
- 그 외 파일은 두지 않는다.

---

## 2. manifest.json 전체 스키마

```json
{
  "orderId": "ord_a1b2c3",
  "quantity": 1,
  "orderMetadata": {
    "createdAt": "2026-04-24T22:00:00Z",
    "projectId": "proj_x1y2",
    "projectName": "2026 봄 다이어트",
    "projectPeriod": {
      "startDate": "2026-02-01",
      "endDate": "2026-04-30"
    },
    "orderRange": {
      "startDate": "2026-02-01",
      "endDate": "2026-04-30"
    }
  },
  "bookStructure": {
    "sections": ["cover", "dailyPages", "summary"]
  },
  "cover": {
    "title": "2026 봄 다이어트",
    "period": "2026.02.01 ~ 2026.04.30",
    "coverImagePath": "images/cover.jpg",
    "startWeight": 75.5,
    "endWeight": 70.2
  },
  "dailyPages": [
    {
      "date": "2026-02-01",
      "weight": 75.5,
      "reflection": "오늘은 의욕적으로 시작. 아침부터 가볍게 걸었다.",
      "meals": {
        "breakfast": {
          "photoPath": "images/2026-02-01-breakfast.jpg",
          "description": "두부 스크램블 + 통밀토스트",
          "carbs": 35,
          "protein": 22,
          "fat": 8,
          "calories": 310
        },
        "lunch":  { "photoPath": "...", "description": "...", "carbs": 0, "protein": 0, "fat": 0, "calories": 0 },
        "dinner": { "photoPath": "...", "description": "...", "carbs": 0, "protein": 0, "fat": 0, "calories": 0 },
        "snack":  null
      }
    }
  ],
  "summary": {
    "totalRecordedDays": 88,
    "averageCalories": 1650,
    "averageMacros": {
      "carbs": 180,
      "protein": 95,
      "fat": 55
    },
    "weightChange": -5.3,
    "weightSeries": [
      { "date": "2026-02-01", "weight": 75.5 },
      { "date": "2026-02-02", "weight": 75.3 }
    ]
  }
}
```

---

## 3. 주요 필드 해설

| 필드 | 값의 출처·의미 |
|------|-------------|
| `orderId` | 주문 식별자. 파트너가 역추적할 때 사용 |
| `quantity` | 책 제작 권수 (정수, ≥1). Order 본체 컬럼에서 직접 주입 — snapshot 외부. 동일 콘텐츠를 N권 인쇄. ADR-0007 |
| `orderMetadata.createdAt` | 주문 생성 시각 (파트너 참고용). 상태 전이 타임스탬프는 포함하지 않음 |
| `orderMetadata.projectPeriod` | 프로젝트 전체 기간 (`Project.startDate` ~ `Project.endDate`) |
| `orderMetadata.orderRange` | 주문 시 선택한 책 수록 구간 (프로젝트 기간의 부분 집합 가능) |
| `cover.period` | `orderRange` 기준 "YYYY.MM.DD ~ YYYY.MM.DD" |
| `cover.coverImagePath` | **ZIP 내부 상대경로** (예: `images/cover.jpg`). 프로젝트에 커버 미업로드 시 `null` |
| `cover.startWeight` | **`orderRange` 첫날**의 체중 (없으면 `null`). 주문 생성 시 snapshot에 박제 |
| `cover.endWeight` | **`orderRange` 마지막날**의 체중 (없으면 `null`). 주문 생성 시 snapshot에 박제 |
| `dailyPages[].date` | YYYY-MM-DD 형식 |
| `dailyPages[].weight` | 해당 날짜 체중 (없으면 `null`) |
| `dailyPages[].reflection` | 해당 날짜 회고 (없으면 `null`) |
| `dailyPages[].meals.{slot}` | 4개 슬롯(`breakfast`·`lunch`·`dinner`·`snack`) 각각 끼니 객체 또는 `null` |
| `dailyPages[].meals.{slot}.photoPath` | **ZIP 내부 상대경로** (예: `images/2026-02-01-breakfast.jpg`) |
| `summary.*` | 주문 생성 시점에 계산된 값. 익스포트 시 재계산하지 않음 |
| `summary.weightChange` | `endWeight - startWeight` (둘 중 하나라도 `null`이면 `null`) |
| `summary.averageCalories` | 끼니 0건이면 `null`, 1건 이상이면 평균 칼로리 |
| `summary.averageMacros` | 끼니 0건이면 객체 자체 `null`, 1건 이상이면 `{ carbs, protein, fat }` 평균 |

### 상태 정보 없음

`orderMetadata`에는 `status`·`processingAt`·`completedAt`·`cancelledAt`이 **존재하지 않는다**. 상태 관리는 시스템 내부(`Order` 테이블) 책임이며 파트너는 상태를 알 필요가 없다.

---

## 4. 파일명 규칙

- 커버 이미지: `cover.jpg`
- 끼니 이미지: `{YYYY-MM-DD}-{slot}.{ext}` (예: `2026-02-01-breakfast.jpg`)
- `slot` 값: `breakfast` | `lunch` | `dinner` | `snack`
- 확장자: 원본에 따라 `jpg` | `png` | `webp`

---

## 5. 이미지 경로 변환 규약

### 입력 (`Order.snapshot`)
서버의 **원본 파일 경로**를 저장. 예: `data/images/covers/abc.jpg`, `data/images/xyz.jpg`

### 출력 (manifest.json)
**ZIP 내부 상대경로**로 변환. 예: `images/cover.jpg`, `images/2026-02-01-breakfast.jpg`

### 변환 절차
익스포트 서비스는 다음을 수행한다:
1. snapshot의 원본 파일 경로에서 바이너리 읽기
2. ZIP의 `images/` 폴더에 **파일명 규칙**(§4)에 따른 이름으로 복사
3. manifest.json에는 **ZIP 상대경로**만 기록

### 필드명 매핑

snapshot과 manifest는 **콘텐츠 구조는 1:1**이지만 이미지 경로 필드는 **이름·값 모두 다르다**. 레이어 구분을 이름에 인코딩하기 위해 snapshot은 `*SourcePath`, manifest는 `*Path` 계열 사용.

| snapshot (서버 원본) | manifest (ZIP 상대) |
|---|---|
| `cover.coverSourcePath` | `cover.coverImagePath` |
| `dailyPages[].meals.{slot}.photoSourcePath` | `dailyPages[].meals.{slot}.photoPath` |

경로 외의 모든 필드(`description`·매크로·`weight`·`reflection`·`date` 등)는 **이름·값 그대로** 패스스루된다. 즉 익스포트 서비스의 직렬화 작업은 실질적으로 "이미지 경로 2종 필드의 이름·값 치환"으로 축소된다.

### meals 구조 동일성

snapshot과 manifest 모두 **동일한 객체형 4슬롯 고정 키**(`{ breakfast, lunch, dinner, snack }`) 구조를 쓴다. DB의 `Meal` 테이블은 정규화된 별도 엔티티(배열 저장)이지만, snapshot 생성 시점에 Service가 `slot` 기준으로 그루핑해 객체형 JSON으로 직렬화한다. 이 결정의 근거는 [erd/04-order.md §3](../erd/04-order.md) "구조 일관 원칙".

---

## 6. 변경 이력

| 버전 | 날짜 | 변경 내용 |
|------|------|---------|
| 1.0 | 2026-04-24 | 최초 작성 — ADR-0006에서 상세 스펙 분리 이관 |
