# 04 — 과거 기록 탐색

- **관련 엔티티**: `DailyEntry` (읽기 전용)
- **의존 문서**: [README.md](./README.md), [02-daily-entry.md](./02-daily-entry.md)

---

## 1. 개요

과거에 작성한 일일 기록을 자유롭게 탐색하는 뷰. 강제 비교 UI 없이 달력 · 리스트 중심으로 제공하여 감정 중심 컨셉을 뒷받침한다.

---

## 2. 유저 시나리오

### S4. 과거 기록 탐색

1. 달력 뷰 또는 리스트 뷰 진입
2. 원하는 날짜 클릭 → 해당 일일 기록 상세 조회
3. 필요 시 편집 · 삭제

---

## 3. 기능 요구사항

| ID | 요구사항 |
|----|---------|
| FR-L1-V01 | 달력 뷰 (월 단위) — 기록 있는 날짜 표시 |
| FR-L1-V02 | 리스트 뷰 (최근 순) |
| FR-L1-V03 | 특정 날짜 클릭 → 해당 일일 기록 상세 조회 |

---

## 4. 화면

| 화면 | 경로 | 주요 구성 | 명세 |
|------|------|---------|------|
| 활성 프로젝트 달력+리스트 통합 | `/project` | 좌(달력 마커) + 우(선택 날짜 상세) + 하단(월별 카드 리스트). 모바일은 탭+시트 | [screens/02-project.md](../screens/02-project.md) |
| 종료 프로젝트 표지·요약 회상 | `/history/{id}` | 주문 상세의 `OrderDetailMeta`+`OrderDetailSummary` 재사용 — 표지·기간·요약·"이 책 펼쳐 보기" 노출(timeline·취소 미노출). 달력·일일 탐색은 미포함 (v0.2.5) | [screens/03-history.md](../screens/03-history.md) §2 |
| 종료 프로젝트 책 페이지 탐색 | `/book-preview?projectId={id}` | 책 형식 페이지 넘기기로 일일 콘텐츠 회상 (v0.2.5에서 일일 탐색 동선 위임) | [screens/04-book-preview.md](../screens/04-book-preview.md) |

> **v0.2.4 화면 통합 결정 (D1)**: PRD 초안에서 4개 라우트(`/calendar`·`/entries`·`/projects/{id}/calendar`·`/projects/{id}/entries`)로 분리됐던 "달력 뷰"·"리스트 뷰"는 [screens/02-project.md](../screens/02-project.md)가 한 화면(`/project`)에서 좌·우·하단 3분할로 통합 흡수한다. 종료 프로젝트는 [screens/03-history.md](../screens/03-history.md)의 `/history/{id}`가 02-project ProjectShell을 ID 기반으로 재사용. 분리 라우트는 폐기.

> **v0.2.5 정정**: 위 D1의 "종료 프로젝트 ProjectShell 재사용" 부분은 폐기. `/history/{id}`는 주문 상세 컴포넌트(`OrderDetailMeta`+`OrderDetailSummary`)를 재사용해 **표지+요약 회상 톤**으로 표시하고(timeline·취소·상태 뱃지 미노출), 종료 프로젝트의 일일 페이지 탐색은 `/book-preview?projectId={id}`로 위임한다. 이 변경 배경: 카드 클릭 결과 화면이 `/project` 활성 프로젝트와 시각적으로 같아져 "회상" 의도가 흐려짐 → 콘텐츠 회상은 책 형식, 일일 탐색은 페이지 넘기기로 동선 분리. 03-history §12 v0.2.5·08-orders-user §12 v0.2.5 박제 노트 참조.

> **URL 설계 원칙**: 활성 프로젝트는 서비스 계층에서 암묵 선택되므로 URL 생략(`/project`). 종료 프로젝트 탐색은 `/history/{id}`로 명시. 날짜 상세는 해당 맥락의 경로를 따른다 — 활성은 `/entries/{date}`, 종료는 `/projects/{id}/entries/{date}` (상세는 [02-daily-entry.md §5](./02-daily-entry.md) + [screens/05-entry.md](../screens/05-entry.md)).

---

## 5. Post-MVP 확장 포인트

(현재 비어 있음)
