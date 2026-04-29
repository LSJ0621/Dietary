"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ClipboardList,
  History,
  Home,
  LayoutDashboard,
  Menu,
  Notebook,
  ShieldUser,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";

// docs/screens/00-layout.md §3 — 사이드바 5메뉴 + 09-admin §0(0.3 변경) 관리자 아코디언.
// 사용자 요구: 어느 폭에서도 사이드바는 그대로 표시. 모바일 전용 토글/오버레이 패턴 X.
// 햄버거는 데스크탑·모바일 동일하게 펼침/접힘 토글로만 작동. localStorage 영속.
//
// 관리자 아코디언:
//  - 부모 노드 "관리자"는 href 없음(토글 전용) — 클릭 시 펼침/접힘만
//  - 자식 활성 시 부모 자동 펼침 (렌더 시점 계산 + localStorage 영속)
//  - localStorage 키 'sidebar:admin-expanded' 별도 영속

interface NavItem {
  label: string;
  // 부모 노드는 href 없음(토글만). 자식·일반 노드는 href 필수.
  href?: string;
  icon: LucideIcon;
  matchPrefix?: string;
  // 아코디언 자식 — 부모 노드만 사용
  children?: NavItem[];
}

const NAV: NavItem[] = [
  { label: "홈", href: "/", icon: Home, matchPrefix: "/" },
  { label: "내 프로젝트", href: "/project", icon: Notebook, matchPrefix: "/project" },
  { label: "히스토리", href: "/history", icon: History, matchPrefix: "/history" },
  { label: "책 미리보기", href: "/book-preview", icon: BookOpen, matchPrefix: "/book-preview" },
  { label: "주문 내역", href: "/orders", icon: ShoppingBag, matchPrefix: "/orders" },
  {
    label: "관리자",
    icon: ShieldUser,
    children: [
      // 자식 매칭 정책: '/admin'은 정확 매칭, '/admin/orders'는 prefix 매칭으로
      // 자연스럽게 갈리도록 `isActive` 함수에서 처리(자식 두 개 중 더 구체적인 path가
      // 먼저 매칭되도록).
      { label: "대시보드", href: "/admin", icon: LayoutDashboard, matchPrefix: "/admin" },
      { label: "주문 조회", href: "/admin/orders", icon: ClipboardList, matchPrefix: "/admin/orders" },
    ],
  },
];

const COLLAPSE_STORAGE_KEY = "sidebar:collapsed";
const ADMIN_EXPANDED_STORAGE_KEY = "sidebar:admin-expanded";

// 자식 한 노드 활성 매칭 — 더 구체적인 prefix가 먼저 매칭되도록.
// children 배열의 매칭 순서를 길이 내림차순으로 정렬해 사용한다.
function isLeafActive(pathname: string, item: NavItem): boolean {
  if (!item.matchPrefix) return false;
  if (item.matchPrefix === "/") return pathname === "/";
  // 정확 매칭 또는 하위 경로
  return pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
}

// 자식이 여러 개일 때 그중 활성 자식 1개만 선택 — 더 구체적인(긴) matchPrefix 우선.
// 예: pathname='/admin/orders' → '/admin/orders'(자식2)이 '/admin'(자식1)보다 먼저 매칭되어야 함.
function findActiveChild(pathname: string, children: NavItem[]): NavItem | null {
  // matchPrefix 길이 내림차순 정렬 후 첫 매칭
  const sorted = [...children].sort(
    (a, b) => (b.matchPrefix?.length ?? 0) - (a.matchPrefix?.length ?? 0),
  );
  for (const child of sorted) {
    if (isLeafActive(pathname, child)) return child;
  }
  return null;
}

export function Sidebar() {
  const pathname = usePathname();
  // 사이드바는 페이지당 1개만 mount되므로 정적 ID 안전.
  // useId() 사용 시 일부 페이지(예: /admin의 recharts 트리)에서 SSR/CSR 카운터가
  // 어긋나 hydration mismatch가 발생함 → 정적 ID로 회피.
  const navId = "app-sidebar-nav";

  const [collapsed, setCollapsed] = useState(false);
  // 관리자 아코디언 펼침 상태 — 렌더 시 자식 활성이면 자동 펼침
  const [adminExpanded, setAdminExpanded] = useState(false);

  // 폭 분기 — 데스크탑은 localStorage 영속, <1024px는 항상 접힘 (mount + resize 모두 적용)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const apply = () => {
      if (mq.matches) {
        setCollapsed(true);
        return;
      }
      const stored = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
      setCollapsed(stored === "true");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 관리자 아코디언 펼침 상태 복원 + 자식 활성 시 강제 펼침.
  // 자식 활성이면 localStorage 값을 무시하고 펼침(사용자가 직접 폴드해도 라우트 들어가면 다시 펼침).
  useEffect(() => {
    const stored = window.localStorage.getItem(ADMIN_EXPANDED_STORAGE_KEY);
    const adminItem = NAV.find((n) => n.children);
    const childActive = adminItem?.children
      ? !!findActiveChild(pathname, adminItem.children)
      : false;
    if (childActive) {
      setAdminExpanded(true);
    } else {
      setAdminExpanded(stored === "true");
    }
  }, [pathname]);

  // 사이드바 폭을 CSS 변수로 동기화 (메인 영역 좌측 마진과 일치)
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--sidebar-w",
      collapsed ? "64px" : "174px",
    );
  }, [collapsed]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (window.matchMedia("(min-width: 1024px)").matches) {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
    }
  };

  const toggleAdminExpanded = () => {
    const next = !adminExpanded;
    setAdminExpanded(next);
    window.localStorage.setItem(ADMIN_EXPANDED_STORAGE_KEY, String(next));
  };

  return (
    <>
      {collapsed && (
        <button
          type="button"
          className="diet-floating-burger"
          onClick={toggleCollapsed}
          aria-label="사이드바 펼치기"
          aria-expanded={false}
          aria-controls={navId}
        >
          <Menu size={20} strokeWidth={1.6} />
        </button>
      )}

      <aside
        id={navId}
        className={collapsed ? "diet-sidebar is-collapsed" : "diet-sidebar"}
        aria-label="주요 메뉴"
        aria-hidden={collapsed}
      >
        <div className="diet-sidebar-head">
          <Link href="/" className="diet-logo" aria-label="Dietary 홈">
            Dietary
          </Link>
          <button
            type="button"
            className="diet-burger"
            onClick={toggleCollapsed}
            aria-label="사이드바 접기"
            aria-expanded={true}
            aria-controls={navId}
            tabIndex={collapsed ? -1 : 0}
          >
            <Menu size={16} strokeWidth={1.7} />
          </button>
        </div>

        <nav className="diet-nav">
          {NAV.map((item, idx) => {
            const Icon = item.icon;

            // 부모(아코디언) 노드 — children 보유
            if (item.children) {
              const activeChild = findActiveChild(pathname, item.children);
              const expanded = adminExpanded;
              return (
                <div key={item.label} className="diet-nav-group">
                  {/* 일반 메뉴와 관리자 사이 얇은 구분선 */}
                  {idx > 0 && <div className="diet-nav-divider" aria-hidden="true" />}
                  <button
                    type="button"
                    className={`diet-nav-item diet-nav-parent${activeChild ? " has-active-child" : ""}`}
                    aria-expanded={expanded}
                    onClick={toggleAdminExpanded}
                    tabIndex={collapsed ? -1 : 0}
                  >
                    <Icon size={15} strokeWidth={1.75} />
                    <span>{item.label}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={1.7}
                      className={`diet-nav-chevron${expanded ? " is-expanded" : ""}`}
                    />
                  </button>
                  {expanded && (
                    <div className="diet-nav-children" role="group" aria-label={item.label}>
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        const isActive = activeChild?.href === child.href;
                        return (
                          <Link
                            key={child.href}
                            href={child.href ?? "#"}
                            className={
                              isActive
                                ? "diet-nav-item diet-nav-child is-active"
                                : "diet-nav-item diet-nav-child"
                            }
                            aria-current={isActive ? "page" : undefined}
                            tabIndex={collapsed ? -1 : 0}
                          >
                            <ChildIcon size={14} strokeWidth={1.75} />
                            <span>{child.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // 일반 메뉴
            const active = isLeafActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href ?? "#"}
                className={active ? "diet-nav-item is-active" : "diet-nav-item"}
                aria-current={active ? "page" : undefined}
                tabIndex={collapsed ? -1 : 0}
              >
                <Icon size={15} strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
