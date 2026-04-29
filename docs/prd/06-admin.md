# 06 — 파트너 관리자

- **관련 엔티티**: `Order`
- **의존 문서**: [README.md](./README.md), [05-order.md](./05-order.md), [07-export.md](./07-export.md)

---

## 1. 개요

주문을 처리하는 파트너(가상의 스위트북) 관점의 관리자 페이지. 과제 범위상 별도 인증 없이 `/admin` 경로로 접근한다. 심사자가 `/admin`에서 ZIP 다운로드 · 상태 전이를 직접 시연한다.

---

## 2. 유저 시나리오

### S7. 파트너 관리자 흐름 (심사자가 `/admin` 접속)

1. `/admin` → 주문 목록 테이블
2. 접수된 주문 클릭 → 상세
3. **"ZIP 내보내기 & 처리 시작"** 버튼 → ZIP 다운로드 + 주문을 처리 중 상태로 전환
4. 인쇄 완료 후 **"완료 처리"** 버튼 → 주문을 완료 상태로 전환

---

## 3. 기능 요구사항

| ID | 요구사항 |
|----|---------|
| FR-L2-A01 | `/admin` 경로 — 별도 인증 없이 접근 (과제 범위상 단순화) |
| FR-L2-A02 | 운영자 대시보드(`/admin`) — KPI 4카드(`todayPending`·`totalPending`·`totalProcessing`·`thisWeekCompleted`) + "처리해야 하는 건" 페이지네이션 카드(`failedExportPending` 흡수: 실패 N · 접수 M) + 최근 7일 추이 차트(접수·완료 막대 + X축 클릭 점프) |
| FR-L2-A03 | 주문 목록 테이블(`/admin/orders`) — ID · 프로젝트명 · 기간 · 수량(권) · 상태 · 생성일 + [처리하기] 선택 모드(다중 선택 + 일괄 처리 확인 모달 + 부분 성공 결과 모달) |
| FR-L2-A04 | 주문 상세 조회 — 표지·메타·timeline + snapshot 전체(dailyPages 펼침 + 사진 라이트박스) + "사용자 시점으로 보기 →" 점프 |
| FR-L2-A05 | "ZIP 내보내기 & 처리 시작" 원클릭 — 접수 상태에서만 활성. ZIP 다운로드 성공 후에만 처리 중 전이 |
| FR-L2-A06 | "ZIP 다시 받기" 보조 액션 — 처리 중 상태에서 분실 복구용. 상태 전이 없이 `GET .../export`만 호출 |
| FR-L2-A07 | "완료 처리" 버튼 — 처리 중 상태에서만 활성화 |
| FR-L2-A08 | 상태 필터 · 정렬 |

---

## 4. 화면

| 화면 | 경로 | 주요 구성 | 명세 |
|------|------|---------|------|
| 운영자 대시보드 | `/admin` | KPI 4카드 + "처리해야 하는 건" 페이지네이션 카드 + 최근 7일 추이 차트 | [screens/09-admin.md](../screens/09-admin.md) |
| 주문 관리 목록 | `/admin/orders` | 주문 테이블 + 상태 필터(5종) + 정렬 + 페이지네이션 + [처리하기] 선택 모드 + 일괄 처리 모달 | [screens/09-admin.md](../screens/09-admin.md) |
| 주문 상세 (관리자) | `/admin/orders/{id}` | 표지·메타·timeline + snapshot 전체(dailyPages 펼침) + **"ZIP 내보내기 & 처리 시작" 원클릭** + "완료 처리" + 부분 실패 안전망 | [screens/09-admin.md](../screens/09-admin.md) |

> **v0.2.4 화면 통합 결정**: PRD 06(관리자) + PRD 07(ZIP 익스포트)는 [screens/09-admin.md](../screens/09-admin.md) 한 화면에서 통합 정의된다 — *"ZIP 내보내기 & 처리 시작"*이 두 호출 시퀀스(`GET .../export` Blob 다운로드 성공 → `PATCH .../start-processing`)를 단일 액션으로 묶기 때문 — ZIP 다운로드가 실패하면 상태는 pending 유지, 성공 후에만 처리 중으로 전이(API 07 §1 주석 정합). admin 영역(`/admin`·`/admin/orders`·`/admin/orders/[id]`)도 사이드바를 그대로 노출하며, 별도 평가자용 진입은 직접 `/admin` URL로 가능.

---

## 5. Post-MVP 확장 포인트

(현재 비어 있음)
