// 09-admin §0 — 사이드바 관리자 아코디언 동작 검증.
// 1) "관리자" 클릭 시 펼침/접힘 토글 (자식 노드 노출/비노출).
// 2) 자식 활성(`/admin/orders`)일 때 부모 자동 펼침 — usePathname mock으로 검증.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// next/navigation usePathname을 테스트별로 다른 값으로 mock하기 위해 변수 사용.
const pathnameMock = jest.fn<string, []>();

jest.mock("next/navigation", () => ({
  usePathname: () => pathnameMock(),
}));

import { Sidebar } from "@/app/_components/sidebar";

describe("Sidebar — 관리자 아코디언", () => {
  beforeEach(() => {
    // 각 테스트는 데스크탑(>=1024px)으로 시작 — 사이드바 펼침 상태로 렌더.
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: (q: string) => ({
        matches: q.includes("min-width: 1024px"),
        media: q,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: () => false,
      }),
    });
    window.localStorage.clear();
  });

  it("관리자 부모 노드가 보이고, 클릭 시 자식 메뉴가 펼쳐진다", async () => {
    pathnameMock.mockReturnValue("/"); // 자식 비활성 — 처음엔 접힘
    const user = userEvent.setup();
    render(<Sidebar />);

    const parent = screen.getByRole("button", { name: /관리자/ });
    expect(parent).toHaveAttribute("aria-expanded", "false");
    // 처음엔 자식이 비표시
    expect(screen.queryByRole("link", { name: /대시보드/ })).not.toBeInTheDocument();

    await user.click(parent);
    expect(parent).toHaveAttribute("aria-expanded", "true");
    // 자식 메뉴 노출
    expect(screen.getByRole("link", { name: /대시보드/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /주문 조회/ })).toBeInTheDocument();
  });

  it("자식이 활성(`/admin/orders`)이면 부모가 자동으로 펼쳐진다", () => {
    pathnameMock.mockReturnValue("/admin/orders");
    render(<Sidebar />);

    const parent = screen.getByRole("button", { name: /관리자/ });
    expect(parent).toHaveAttribute("aria-expanded", "true");
    // "주문 조회" 자식이 활성 표시
    const child = screen.getByRole("link", { name: /주문 조회/ });
    expect(child).toHaveAttribute("aria-current", "page");
  });

  it("아코디언 토글 후 다시 클릭하면 접힌다", async () => {
    pathnameMock.mockReturnValue("/");
    const user = userEvent.setup();
    render(<Sidebar />);

    const parent = screen.getByRole("button", { name: /관리자/ });
    await user.click(parent); // 펼침
    expect(parent).toHaveAttribute("aria-expanded", "true");

    await user.click(parent); // 다시 접힘
    expect(parent).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /대시보드/ })).not.toBeInTheDocument();
  });
});
