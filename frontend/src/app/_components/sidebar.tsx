"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  BookOpen,
  History,
  Home,
  Menu,
  Notebook,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";

// docs/screens/00-layout.md §3 — 사이드바 5메뉴.
// 사용자 요구: 어느 폭에서도 사이드바는 그대로 표시. 모바일 전용 토글/오버레이 패턴 X.
// 햄버거는 데스크탑·모바일 동일하게 펼침/접힘 토글로만 작동. localStorage 영속.

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  matchPrefix: string;
}

const NAV: NavItem[] = [
  { label: "홈", href: "/", icon: Home, matchPrefix: "/" },
  { label: "내 프로젝트", href: "/project", icon: Notebook, matchPrefix: "/project" },
  { label: "히스토리", href: "/history", icon: History, matchPrefix: "/history" },
  { label: "책 미리보기", href: "/book-preview", icon: BookOpen, matchPrefix: "/book-preview" },
  { label: "주문 내역", href: "/orders", icon: ShoppingBag, matchPrefix: "/orders" },
];

const STORAGE_KEY = "sidebar:collapsed";

function isActive(pathname: string, item: NavItem): boolean {
  if (item.matchPrefix === "/") return pathname === "/";
  // 정확 매칭 — `/project`는 활성, `/projects/new` 같은 다른 라우트는 비활성
  // (명세 §3.3 "stub 진입 시에는 어떤 메뉴도 활성으로 표시하지 않음")
  return pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const navId = useId();

  const [collapsed, setCollapsed] = useState(false);

  // 폭 분기 — 데스크탑은 localStorage 영속, <1024px는 항상 접힘 (mount + resize 모두 적용)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const apply = () => {
      if (mq.matches) {
        setCollapsed(true);
        return;
      }
      const stored = window.localStorage.getItem(STORAGE_KEY);
      setCollapsed(stored === "true");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 사이드바 폭을 CSS 변수로 동기화 (메인 영역 좌측 마진과 일치)
  // 접힘 시 64px — floating 햄버거가 자리할 좌측 공간 확보
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--sidebar-w",
      collapsed ? "64px" : "174px",
    );
  }, [collapsed]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // 영속은 데스크탑(≥1024px)에서만 — 모바일은 매번 접힘 시작 정책
    if (window.matchMedia("(min-width: 1024px)").matches) {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    }
  };

  return (
    <>
      {/* 접힘 시 좌상단에 떠 있는 햄버거 — 사이드바를 다시 펼치는 진입로 */}
      {collapsed && (
        <button
          type="button"
          className="diet-floating-burger"
          onClick={toggle}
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
          <Link href="/" className="diet-logo" aria-label="SweetBook 홈">
            SweetBook
          </Link>
          <button
            type="button"
            className="diet-burger"
            onClick={toggle}
            aria-label="사이드바 접기"
            aria-expanded={true}
            aria-controls={navId}
            tabIndex={collapsed ? -1 : 0}
          >
            <Menu size={16} strokeWidth={1.7} />
          </button>
        </div>

        <nav className="diet-nav">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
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
