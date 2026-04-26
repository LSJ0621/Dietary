// 대시보드 응답 타입 — docs/api/03-dashboard.md + docs/screens/README §5 D2·D4 전제 결정 적용

export type DashboardResponse =
  | DashboardActive
  | DashboardCompleted
  | DashboardEmpty;

export interface DashboardActive {
  state: "active";
  project: {
    id: string;
    name: string;
    startDate: string; // YYYY-MM-DD
    endDate: string;
    coverImagePath: string | null;
  };
  metrics: {
    currentWeight: number | null;
    startWeight: number | null;
    weightChange: number | null;
    streak: number;
    totalDays: number;
    recordedDays: number;
    progressPercentage: number;
    chart: ChartPoint[];
    // D2 — 오늘 한 줄 기록 여부. 별도 호출 없이 단일 응답에서 판정
    recordedToday: boolean;
  };
  // D4 — 미처리 주문(pending|processing) 존재 여부. 케이스 A에도 노출해 별도 호출 회피
  hasUnprocessedOrder: boolean;
}

export interface ChartPoint {
  date: string; // YYYY-MM-DD
  weight: number;
}

export interface DashboardCompleted {
  state: "completed";
  project: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    coverImagePath: string | null;
    totalRecordedDays: number;
  };
  // 본 케이스(B) 진입 조건상 항상 false. PRD 03 §1.2 — 미처리 주문이 있는 종료 프로젝트는
  // 별도 안내로 분기되며 화면 명세는 screens 01-home에서 다루지 않음
  hasUnprocessedOrder: false;
}

export interface DashboardEmpty {
  state: "empty";
}

// 슬라이더용 — GET /projects/:id/entries?limit=10 응답 항목
export interface RecentEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weight: number | null;
  reflection: string | null;
  mealCount: number;
  firstMealImagePath: string | null;
}
