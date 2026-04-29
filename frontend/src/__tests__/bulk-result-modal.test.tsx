// 09-admin §5.17 결과 모달 — 실패 케이스 분기 노출 + 단건 재시도 흐름.
// 1) failed 배열의 각 행이 [다시 처리] 버튼과 함께 노출.
// 2) [다시 처리] 클릭 시 startProcessing(id) 호출, 성공하면 그 행이 사라짐.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// startProcessing은 jest.fn으로 교체 — 단건 재시도 동작만 검증.
const startProcessingMock = jest.fn();

jest.mock("@/lib/api/admin", () => ({
  startProcessing: (id: string) => startProcessingMock(id),
}));

// sonner toast — noop으로
jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

import { BulkResultModal } from "@/components/admin/bulk-result-modal";
import type {
  AdminOrderListItem,
  BatchStartProcessingResponse,
} from "@/lib/types/admin";

const items: AdminOrderListItem[] = [
  {
    id: "ord-success-1",
    projectId: "p1",
    projectName: "성공 프로젝트",
    rangeStart: "2026-04-01",
    rangeEnd: "2026-04-10",
    quantity: 1,
    status: "pending",
    createdAt: "2026-04-25T01:00:00.000Z",
    lastExportFailureCode: null,
    lastExportFailureAt: null,
  },
  {
    id: "ord-failed-1",
    projectId: "p2",
    projectName: "이미 처리된 프로젝트",
    rangeStart: "2026-04-01",
    rangeEnd: "2026-04-10",
    quantity: 1,
    status: "processing",
    createdAt: "2026-04-26T01:00:00.000Z",
    lastExportFailureCode: null,
    lastExportFailureAt: null,
  },
];

// AdminOrderDetail 모양은 본 테스트에 영향이 적으므로 최소 필드만 cast.
const result: BatchStartProcessingResponse = {
  // success는 [다시 처리] 분기 검증에 영향 없음. 카운트만 사용.
  success: [
    {
      id: "ord-success-1",
      projectId: "p1",
      rangeStart: "2026-04-01",
      rangeEnd: "2026-04-10",
      quantity: 1,
      status: "processing",
      processingAt: "2026-04-29T01:00:00.000Z",
      completedAt: null,
      cancelledAt: null,
      createdAt: "2026-04-25T01:00:00.000Z",
      // snapshot 모양은 본 테스트에서 미사용
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      snapshot: {} as any,
    },
  ],
  failed: [
    {
      id: "ord-failed-1",
      errorCode: "INVALID_STATUS_TRANSITION",
      message: "이미 처리 중인 주문입니다.",
    },
  ],
};

describe("BulkResultModal — 실패 케이스 분기", () => {
  beforeEach(() => {
    startProcessingMock.mockReset();
  });

  it("성공·실패 카운트가 헤드라인에 노출되고 실패 행에 [다시 처리]가 보인다", () => {
    render(
      <BulkResultModal
        result={result}
        items={items}
        onClose={() => {}}
      />,
    );

    // 헤드라인 텍스트 — "2건 중 1건은 처리됐고, 1건은 실패했어요."
    expect(screen.getByText(/2건 중 1건은 처리됐고/)).toBeInTheDocument();
    // 실패 행에 사유 텍스트
    expect(screen.getByText(/이미 처리 중인 주문입니다/)).toBeInTheDocument();
    // [다시 처리] 버튼
    expect(
      screen.getByRole("button", { name: /주문 ord-failed-1 다시 처리/ }),
    ).toBeInTheDocument();
  });

  it("[다시 처리] 클릭 시 단건 startProcessing 호출 후 그 행이 사라진다", async () => {
    startProcessingMock.mockResolvedValueOnce({
      id: "ord-failed-1",
      status: "processing",
    });
    const user = userEvent.setup();
    render(
      <BulkResultModal
        result={result}
        items={items}
        onClose={() => {}}
      />,
    );

    const retryBtn = screen.getByRole("button", {
      name: /주문 ord-failed-1 다시 처리/,
    });
    await user.click(retryBtn);

    await waitFor(() => {
      expect(startProcessingMock).toHaveBeenCalledWith("ord-failed-1");
    });

    // 재시도 성공 — 실패 행이 사라짐
    await waitFor(() => {
      expect(
        screen.queryByText(/이미 처리 중인 주문입니다/),
      ).not.toBeInTheDocument();
    });
  });
});
