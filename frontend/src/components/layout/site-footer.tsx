import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <p>
          오늘의 한 줄, 한 권의 책 · SweetBook
        </p>
        <Link
          href="/admin"
          className="transition-colors hover:text-foreground"
        >
          관리자 페이지
        </Link>
      </div>
    </footer>
  );
}
