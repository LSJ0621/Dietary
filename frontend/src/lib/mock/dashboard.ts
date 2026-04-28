import type {
  DashboardResponse,
  DashboardActive,
  DashboardCompleted,
  DashboardEmpty,
  ChartPoint,
} from "@/lib/types/dashboard";
import { MOCK_IMAGES } from "./images";

export type CaseId = "A" | "B" | "C";

export function getMockDashboard(caseId: string | undefined): DashboardResponse {
  const c = (caseId?.toUpperCase() ?? "A") as CaseId;
  switch (c) {
    case "B":
      return mockCompleted;
    case "C":
      return mockEmpty;
    case "A":
    default:
      return mockActive;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// 케이스 A — 활성 프로젝트 "2026 봄 다이어트"
// 차트: 70.0 → 65.2 (약 4.8kg 감량). 의도적 결손 구간 2~3 (선이 끊김)
// ──────────────────────────────────────────────────────────────────────────

function buildChart(): ChartPoint[] {
  const raw: Array<[string, number]> = [
    ["2026-02-01", 70.0],
    ["2026-02-03", 69.6],
    ["2026-02-05", 69.4],
    ["2026-02-08", 69.1],
    ["2026-02-10", 68.9],
    ["2026-02-13", 68.6],
    ["2026-02-15", 68.4],
    ["2026-02-18", 68.0],
    // 결손 ── 2/19 ~ 2/24
    ["2026-02-25", 67.8],
    ["2026-02-28", 67.5],
    ["2026-03-02", 67.2],
    ["2026-03-05", 67.0],
    ["2026-03-08", 66.8],
    ["2026-03-11", 66.6],
    ["2026-03-14", 66.4],
    // 결손 ── 3/15 ~ 3/19
    ["2026-03-20", 66.5], // 살짝 반등
    ["2026-03-23", 66.2],
    ["2026-03-26", 66.0],
    ["2026-03-29", 65.8],
    ["2026-04-01", 65.7],
    ["2026-04-04", 65.5],
    ["2026-04-08", 65.4],
    ["2026-04-12", 65.3],
    // 결손 ── 4/13 ~ 4/18
    ["2026-04-20", 65.4],
    ["2026-04-23", 65.2],
  ];
  return raw.map(([date, weight]) => ({ date, weight }));
}

const mockActive: DashboardActive = {
  state: "active",
  project: {
    id: "clxa_spring_2026",
    name: "2026 봄 다이어트",
    startDate: "2026-02-01",
    endDate: "2026-04-30",
    coverImagePath: MOCK_IMAGES.coverSpring,
  },
  metrics: {
    currentWeight: 65.2,
    startWeight: 70.0,
    weightChange: -4.8,
    streak: 12,
    totalDays: 89,
    recordedDays: 42,
    progressPercentage: 47.19,
    chart: buildChart(),
    recordedToday: false,
  },
  hasUnprocessedOrder: false,
};

// ──────────────────────────────────────────────────────────────────────────
// 케이스 B — 종료 프로젝트, 처리 미완 주문 없음 — "책으로 남기시겠어요?"
// ──────────────────────────────────────────────────────────────────────────

const mockCompleted: DashboardCompleted = {
  state: "completed",
  project: {
    id: "clxb_winter_2025",
    name: "2025 겨울 다이어트",
    startDate: "2025-11-01",
    endDate: "2026-01-31",
    coverImagePath: MOCK_IMAGES.coverWinter,
    totalRecordedDays: 78,
    weightChange: -3.2,
  },
  hasUnprocessedOrder: false,
};

// ──────────────────────────────────────────────────────────────────────────
// 케이스 C — 빈 상태
// ──────────────────────────────────────────────────────────────────────────

const mockEmpty: DashboardEmpty = {
  state: "empty",
};
