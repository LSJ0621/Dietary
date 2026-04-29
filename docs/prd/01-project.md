# 01 — 프로젝트 관리

- **관련 엔티티**: `Project`
- **의존 문서**: [README.md](./README.md) (데이터 모델 · 공통 규칙)
- **연관 문서**: [02-daily-entry.md](./02-daily-entry.md), [05-order.md](./05-order.md)

---

## 1. 개요

프로젝트는 "특정 기간 동안의 다이어트 여정"을 나타내는 최상위 컨테이너. 일일 기록과 주문은 모두 프로젝트에 귀속된다. 활성 프로젝트는 동시에 1개만 존재한다.

---

## 2. 유저 시나리오

### S2. 새 프로젝트 시작

1. "새 프로젝트" 버튼 클릭
2. 이름 · 시작일 · 종료일 입력
3. 프로젝트 활성화 → 대시보드가 새 프로젝트 지표로 전환

### S5 (일부). 프로젝트 자동 종료

1. 프로젝트 종료일 도달 → 종료 상태로 자동 전이
2. 이후 주문 제안 플로우는 [05-order.md](./05-order.md) S5 참조

---

## 3. 기능 요구사항

| ID | 요구사항 |
|----|---------|
| FR-L1-P01 | 새 프로젝트 생성 (이름, 시작일, 종료일) |
| FR-L1-P02 | 활성 프로젝트는 동시에 1개만 존재 |
| FR-L1-P03 | 종료일 도달 시 자동으로 종료 상태로 전이 |
| FR-L1-P04 | 유저 수동 종료 가능 (조기 종료) |
| FR-L1-P05 | 종료된 프로젝트 목록 조회 가능 |
| FR-L1-P06 | 종료된 프로젝트의 기록 수정 가능 (스냅샷으로 기존 주문은 영향 없음) |
| FR-L1-P07 | 프로젝트 생성·편집 시 표지 이미지 업로드 가능 (선택 입력). 주문 시 해당 시점의 표지가 책에 함께 담김 |
| FR-L1-P08 | 프로젝트 편집 가능 (이름·기간·표지 이미지 교체). 기간은 자유롭게 조정 가능하며, 축소로 인해 기록이 잘려나갈 경우 **사용자 확인 후 해당 기록을 함께 soft delete** |

---

## 4. 엣지 케이스

| 케이스 | 처리 |
|--------|------|
| 활성 프로젝트 있는 상태에서 새 프로젝트 생성 시도 | 거부 + "기존 프로젝트 종료 후 시작" 안내 |
| 기존 기록이 있는 날짜 바깥으로 프로젝트 기간 축소 시도 | 확인 다이얼로그 노출("기록 N개가 함께 삭제됩니다") → 확인 시 잘려나갈 `DailyEntry`+`Meal`을 cascade soft delete 후 기간 갱신, 취소 시 폼 유지 |
| 종료된 프로젝트의 표지 이미지 교체 | 허용 — 프로젝트 원본만 갱신됨. 이미 생성된 주문(책)의 표지는 바뀌지 않음 ([ADR-0005](../adr/0005-order-snapshot-policy.md) 참조) |

---

## 5. 화면

| 화면 | 경로 | 주요 구성 | 명세 |
|------|------|---------|------|
| 프로젝트 생성 | `/projects/new` | 이름 · 시작일 · 종료일 · **표지 이미지(선택)** 입력 폼. 활성 1개 제약 안내(NewBlocked) | [screens/06-projects-form.md](../screens/06-projects-form.md) |
| 프로젝트 통합 목록 | `/projects` | 활성 + 종료 통합 카드 그리드(활성 first + endDate desc) + 상태 뱃지. 사이드바 외 화면 | [screens/07-projects-list.md](../screens/07-projects-list.md) |
| 프로젝트 상세 (redirect) | `/projects/{id}` | RSC가 status 보고 redirect — 활성→`/project`, 종료→`/history/{id}`. 화면 자체는 없음 | [screens/07-projects-list.md §3.2](../screens/07-projects-list.md) |
| 프로젝트 편집 | `/projects/{id}/edit` | 이름 · 기간 · 표지 교체 폼. 기간 축소 시 기록 함께 삭제 다이얼로그(`RANGE_SHRINK_ORPHANS_RECORDS` 422 → confirmShrinkDeletes:true 재호출) + (활성만) "책 닫기" 수동 종료 | [screens/06-projects-form.md](../screens/06-projects-form.md) |

> **v0.2.4 화면 통합 결정**: ① `/projects/new`·`/projects/{id}/edit`은 [screens/06-projects-form.md](../screens/06-projects-form.md)가 단일 폼 컴포넌트로 흡수(05-entry의 두 라우트 같은 폼 패턴 답습) ② `/projects/{id}` 단일 라우트는 화면을 갖지 않고 [screens/07-projects-list.md §3.2](../screens/07-projects-list.md)의 redirect 정책으로만 동작 — 02-project(`/project`)·03-history(`/history/{id}`)의 책임 영역 침범 회피 ③ `/projects` 통합 목록은 사이드바 외 화면(4메뉴 평면 구조 유지) — 03-history(종료만)·01-home(활성 1개)으로 충분하므로 보조 진입점.

> **URL 설계 원칙**: 활성 프로젝트는 단일 유저 전제상 서비스 계층에서 암묵 선택되므로 URL에서 생략(예: `/`, `/entries/{date}`). 종료된 프로젝트에 접근할 때만 `/projects/{id}/...` 경로로 명시적 식별.

---

## 6. Post-MVP 확장 포인트

(현재 비어 있음 — 향후 동시성 · 예외처리 · 고도화 요구사항이 추가되면 이 섹션에 누적)
