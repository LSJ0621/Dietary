import { getMockDashboard } from "@/lib/mock/dashboard";

// page.tsx는 RSC + 클라이언트(Sidebar/SiteHeader) 혼합이라 jsdom 단위 렌더가 까다롭다.
// 본 smoke 테스트는 case 분기와 mock 응답의 핵심 필드 무결성만 검증한다.
// 화면 단위 검증은 dev 서버 + 수동 시각 확인으로 진행.

describe("Dashboard mock smoke (v0.2)", () => {
  it("케이스 A — active 상태 + recordedToday/hasUnprocessedOrder 필드를 노출한다", () => {
    const data = getMockDashboard("A");
    expect(data.state).toBe("active");
    if (data.state === "active") {
      expect(data.project.name).toBe("2026 봄 다이어트");
      expect(typeof data.metrics.recordedToday).toBe("boolean");
      expect(typeof data.hasUnprocessedOrder).toBe("boolean");
      expect(data.metrics.chart.length).toBeGreaterThan(0);
    }
  });

  it("케이스 B — completed 상태 + 체중 변화 수치는 비노출(미처리 주문 false)", () => {
    const data = getMockDashboard("B");
    expect(data.state).toBe("completed");
    if (data.state === "completed") {
      expect(data.project.name).toBe("2025 겨울 다이어트");
      expect(data.project.totalRecordedDays).toBe(78);
      expect(data.hasUnprocessedOrder).toBe(false);
    }
  });

  it("케이스 C — empty 상태에는 다른 필드 없음", () => {
    const data = getMockDashboard("C");
    expect(data.state).toBe("empty");
    expect(Object.keys(data)).toEqual(["state"]);
  });
});
