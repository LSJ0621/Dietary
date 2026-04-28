import Link from "next/link";
import { BookOpenCheck, CalendarDays, ListChecks, NotebookPen, ShoppingBag } from "lucide-react";

const NAV = [
  { label: "오늘 기록", href: "/entries/today", icon: NotebookPen },
  { label: "달력", href: "/calendar", icon: CalendarDays },
  { label: "리스트", href: "/entries", icon: ListChecks },
  { label: "주문", href: "/orders", icon: ShoppingBag },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/88 backdrop-blur-xl">
      <div className="mx-auto flex h-[60px] max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2 text-foreground"
          aria-label="SweetBook 홈"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-foreground text-background transition-colors group-hover:bg-primary">
            <BookOpenCheck className="size-[18px]" strokeWidth={1.8} />
          </span>
          <span className="text-base font-semibold">
            SweetBook
          </span>
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
            <Link
              key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-muted-foreground transition-colors hover:bg-card hover:text-foreground sm:px-3"
            >
                <Icon className="size-4" strokeWidth={1.7} />
                <span className="hidden sm:inline">{item.label}</span>
            </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
