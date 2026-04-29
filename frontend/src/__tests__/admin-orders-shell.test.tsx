// 09-admin §5.16 — 선택 모드 동작 검증.
// 1) [처리하기] 버튼 클릭 시 선택 모드 진입 (sticky 띠 노출, 체크박스 컬럼 등장).
// 2) ESC 키로 선택 모드 종료.
// 3) page (offset) 변경 시 체크 초기화.

import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const pushMock = jest.fn();
const refreshMock = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
  useSearchParams: () => new URLSearchParams(""),
}));

// 모달은 Dialog Portal을 띄워서 jsdom에서 무거우므로 noop으로 mock.
// 본 테스트는 선택 모드 진입·종료에 한정.
jest.mock("@/components/admin/bulk-confirm-modal", () => ({
  BulkConfirmModal: () => null,
}));

import { AdminOrdersShell } from "@/app/admin/_components/admin-orders-shell";
import type { AdminOrderListItem } from "@/lib/types/admin";

const baseItems: AdminOrderListItem[] = [
  {
    id: "ord-pending-1",
    projectId: "p1",
    projectName: "테스트 프로젝트 1",
    rangeStart: "2026-04-01",
    rangeEnd: "2026-04-10",
    quantity: 1,
    status: "pending",
    createdAt: "2026-04-25T01:00:00.000Z",
    lastExportFailureCode: null,
    lastExportFailureAt: null,
  },
  {
    id: "ord-pending-2",
    projectId: "p2",
    projectName: "테스트 프로젝트 2",
    rangeStart: "2026-04-01",
    rangeEnd: "2026-04-10",
    quantity: 1,
    status: "pending",
    createdAt: "2026-04-26T01:00:00.000Z",
    lastExportFailureCode: null,
    lastExportFailureAt: null,
  },
  {
    id: "ord-completed-1",
    projectId: "p3",
    projectName: "완료된 주문",
    rangeStart: "2026-03-01",
    rangeEnd: "2026-03-10",
    quantity: 1,
    status: "completed",
    createdAt: "2026-04-20T01:00:00.000Z",
    lastExportFailureCode: null,
    lastExportFailureAt: null,
  },
];

const baseProps = {
  total: 3,
  allTotal: 3,
  counts: { pending: 2, processing: 0, completed: 1, cancelled: 0 },
  items: baseItems,
  status: undefined,
  sort: "createdAt:desc" as const,
  offset: 0,
  pageSize: 10,
};

describe("AdminOrdersShell — 선택 모드", () => {
  beforeEach(() => {
    pushMock.mockClear();
    refreshMock.mockClear();
  });

  it("[처리하기] 클릭 시 선택 모드 sticky 띠가 노출된다", async () => {
    const user = userEvent.setup();
    render(<AdminOrdersShell {...baseProps} />);

    // 선택 모드 OFF — sticky 띠 비노출
    expect(screen.queryByRole("region", { name: "선택 모드" })).not.toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: /처리하기/ });
    await user.click(trigger);

    // 선택 모드 ON — sticky 띠 노출 + 0건 시작
    const bar = screen.getByRole("region", { name: "선택 모드" });
    expect(bar).toBeInTheDocument();
    expect(bar).toHaveTextContent("0건 선택");
    // 체크박스 컬럼 등장 (pending 행 수만큼)
    const checks = screen.getAllByRole("checkbox");
    expect(checks).toHaveLength(2); // pending 2건만 체크박스
  });

  it("ESC 키를 누르면 선택 모드가 종료된다", async () => {
    const user = userEvent.setup();
    render(<AdminOrdersShell {...baseProps} />);

    await user.click(screen.getByRole("button", { name: /처리하기/ }));
    expect(screen.getByRole("region", { name: "선택 모드" })).toBeInTheDocument();

    // ESC 키 — window keydown 리스너가 받음
    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("region", { name: "선택 모드" })).not.toBeInTheDocument();
  });

  it("offset(페이지) 변경 시 선택 모드가 자동 종료된다", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AdminOrdersShell {...baseProps} />);

    await user.click(screen.getByRole("button", { name: /처리하기/ }));
    // 1건 선택
    const checkboxes = screen.getAllByRole("checkbox");
    await user.click(checkboxes[0]);
    expect(screen.getByRole("region", { name: "선택 모드" })).toHaveTextContent(
      "1건 선택",
    );

    // 부모가 offset을 바꿔서 다시 렌더링한 시뮬레이션
    rerender(<AdminOrdersShell {...baseProps} offset={10} />);

    // 선택 모드 종료
    expect(screen.queryByRole("region", { name: "선택 모드" })).not.toBeInTheDocument();
  });
});
