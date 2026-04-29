// 대시보드 응답 타입 — docs/api/03-dashboard.md + docs/screens/01-home.md §11 BE-H1~H4 흡수
// (BE-H1 recordedToday · BE-H2 coverImagePath · BE-H4 hasUnprocessedOrder).
// DashboardCompleted.project.weightChange 는 docs/api/03 §1.2 케이스 B 응답 명세 그대로.

export type DashboardResponse =
  | DashboardActive
  | DashboardCompleted
  | DashboardEmpty
  | DashboardOrderInProgress;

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
    /** currentWeight - startWeight. 둘 중 하나라도 null 이면 null */
    weightChange: number | null;
    streak: number;
    totalDays: number;
    recordedDays: number;
    progressPercentage: number;
    chart: ChartPoint[];
    // BE-H1 — 오늘 한 줄 기록 여부. 별도 호출 없이 단일 응답에서 판정
    recordedToday: boolean;
  };
  // BE-H4 — 미처리 주문(pending|processing) 존재 여부. 케이스 A에도 노출해 별도 호출 회피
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
    /** docs/screens/01-home.md §11 BE-H2 — 표지 흡수 */
    coverImagePath: string | null;
    totalRecordedDays: number;
    /** docs/api/03 §1.2 — 시작 ~ 마지막 체중 변화량. 산출 불가 시 null */
    weightChange: number | null;
  };
  // 본 케이스(B) 진입 조건상 항상 false. PRD 03 §1.2 — 미처리 주문이 있는 종료 프로젝트는
  // 별도 안내(`order-in-progress`)로 분기됨
  hasUnprocessedOrder: false;
}

export interface DashboardEmpty {
  state: "empty";
}

// 종료 프로젝트 + 미처리 주문 1건 분기 — 백엔드 03-dashboard.md §1.2 보강 후보(현 명세 외).
// 백엔드 service 는 본 분기를 만들지 않으므로(미완 주문 있는 종료 프로젝트는 empty 폴백) 현재는
// FE 컴포넌트 정합용 타입. 향후 백엔드가 응답을 추가할 경우 동일 모양을 그대로 받게 된다.
export interface DashboardOrderInProgress {
  state: "order-in-progress";
  project: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    coverImagePath: string | null;
  };
  inProgressOrder: {
    id: string;
    status: "pending" | "processing";
  };
  hasUnprocessedOrder: true;
}

// 슬라이더용 — GET /projects/:id/entries?limit=10 응답 항목
export interface RecentEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weight: number | null;
  reflection: string | null;
  mealCount: number;
  // BE-H3 / BE-P1 — slot 우선순위(아침→점심→저녁→간식)로 가장 빠른 슬롯 한 건.
  firstMeal: {
    slot: "breakfast" | "lunch" | "dinner" | "snack";
    imagePath: string | null;
    foodName: string | null;
  } | null;
}
