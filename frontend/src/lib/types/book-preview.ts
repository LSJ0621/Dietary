// 04-book-preview — `GET /orders/preview` 응답 타입.
// 백엔드 Response DTO 미러 (수동 — frontend.md §4.2).
// 명세 §6 데이터 출처 매핑이 단일 진실. snapshot이 아니라 "미리보기"이므로
// PRD 05 §3.1.1: 박제 X · 실시간 계산.

import type { Meal } from "./project";

// 표지 페이지 (§5.2)
export interface SnapshotCover {
  title: string;
  // 단일 포맷 — "2026.02.01 ~ 2026.04.30 · 89일"
  period: string;
  // null이면 placeholder (00-layout §6.3)
  coverSourcePath: string | null;
  // 시작/마지막 체중 — 둘 중 하나라도 null이면 표지 그 행만 숨김
  startWeight: number | null;
  endWeight: number | null;
}

// 일일 페이지 1장 (§5.3) — 02-project DailyEntry와 모양은 비슷하지만
// 본 응답은 PRD 05 미리보기 응답으로 별도 인터페이스. meals는 객체형 4슬롯.
export interface SnapshotDailyPage {
  date: string; // YYYY-MM-DD
  weight: number | null;
  reflection: string | null;
  meals: {
    breakfast: Meal | null;
    lunch: Meal | null;
    dinner: Meal | null;
    snack: Meal | null;
  };
}

// 표지 미니 차트 + (선택) "통계 자세히 보기" 토글의 평균 수치 (§5.1)
export interface SnapshotSummary {
  totalRecordedDays: number;
  averageCalories: number | null;
  averageMacros: {
    carbs: number | null;
    protein: number | null;
    fat: number | null;
  };
  // 시작 - 마지막 (kg). null이면 표지에 표시하지 않음
  weightChange: number | null;
  // 표지 미니 차트용 (Array<{date, weight}>) — §6 정규화된 컴포넌트 인터페이스
  weightSeries: Array<{ date: string; weight: number }>;
}

// `GET /orders/preview` 본문
export interface OrderPreview {
  projectId: string;
  projectName: string;
  rangeStart: string; // YYYY-MM-DD
  rangeEnd: string;
  cover: SnapshotCover;
  dailyPages: SnapshotDailyPage[];
  summary: SnapshotSummary;
}

// 미리보기 호출 결과 — EmptyRange는 422 에러로 흘러오기보다 별도 마커로 표현하는 게
// 페이지 레벨에서 다루기 쉽다. RSC try/catch에서 422를 잡아 ok=false로 변환.
export type PreviewResult =
  | { ok: true; data: OrderPreview }
  | { ok: false; error: PreviewErrorCode };

// 명세 §10 에러 메시지 표
export type PreviewErrorCode =
  | "PROJECT_NOT_FOUND"
  | "INVALID_RANGE"
  | "RANGE_OUT_OF_PROJECT"
  | "EMPTY_ORDER_RANGE"
  | "UNKNOWN";

// 컨트롤 바 Select용 — 활성/종료 프로젝트 묶음
export interface ProjectOptions {
  active: import("./project").Project | null;
  completed: import("./project").Project[];
}
