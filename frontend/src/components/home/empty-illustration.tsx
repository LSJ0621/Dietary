export function EmptyIllustration() {
  return (
    <div
      role="img"
      aria-label="새 프로젝트를 시작하기 전의 빈 대시보드"
      className="relative h-48 w-full max-w-[360px]"
    >
      <div className="absolute left-1/2 top-3 h-[168px] w-48 -translate-x-1/2 rounded-lg border border-border bg-background p-3 shadow-xl shadow-foreground/8">
        <div className="flex items-center justify-between">
          <span className="h-2 w-16 rounded-full bg-foreground/14" />
          <span className="size-6 rounded-md bg-primary/16" />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <span className="h-16 rounded-lg bg-secondary" />
          <span className="h-16 rounded-lg bg-accent/70" />
          <span className="h-16 rounded-lg bg-muted" />
        </div>
        <div className="mt-4 h-2 rounded-full bg-border">
          <div className="h-full w-1/3 rounded-full bg-primary" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <span className="h-9 rounded-md bg-card ring-1 ring-border" />
          <span className="h-9 rounded-md bg-card ring-1 ring-border" />
        </div>
      </div>
      <div className="absolute bottom-6 left-2 h-20 w-[120px] rounded-lg border border-border bg-card p-2 shadow-lg shadow-foreground/6">
        <span className="block h-3 w-12 rounded-full bg-chart-4/25" />
        <span className="mt-6 block h-2 w-full rounded-full bg-border" />
        <span className="mt-2 block h-2 w-2/3 rounded-full bg-border" />
      </div>
      <div className="absolute bottom-1 right-0 h-24 w-32 rounded-lg border border-border bg-card p-2 shadow-lg shadow-foreground/6">
        <span className="block h-3 w-14 rounded-full bg-primary/20" />
        <div className="mt-5 flex items-end gap-1.5">
          <span className="h-8 w-3 rounded-full bg-primary/35" />
          <span className="h-[52px] w-3 rounded-full bg-primary" />
          <span className="h-6 w-3 rounded-full bg-accent" />
          <span className="h-10 w-3 rounded-full bg-chart-3/55" />
        </div>
      </div>
    </div>
  );
}
