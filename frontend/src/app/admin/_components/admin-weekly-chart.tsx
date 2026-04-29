"use client";

// 09-admin §5.15 — 최근 7일 추이 미니 차트.
// recharts BarChart — 막대 2종(접수=pending 파랑, 완료=completed 초록).
// X축 라벨 "M.D"(KST 변환). 라벨 클릭 시 /admin/orders로 점프(필터 후속 보강).
//
// weight-chart 패턴 참조: ResizeObserver로 wrapper 측정 후 numeric width/height 직접 부여.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminDashboardWeeklyTrendPoint } from "@/lib/types/admin";

interface Props {
  data: AdminDashboardWeeklyTrendPoint[];
}

// "YYYY-MM-DD" → "M.D" (한국어 짧은 월/일 표기)
function formatLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[2])}.${Number(m[3])}`;
}

export function AdminWeeklyChart({ data }: Props) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setSize({ w: Math.floor(width), h: Math.floor(height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // X축 라벨 클릭 시 해당 날짜 쿼리로 이동 (후속 보강 자리)
  const handleLabelClick = (date: string) => {
    router.push(`/admin/orders?date=${date}`);
  };

  return (
    <section className="diet-admin-weekly" aria-label="최근 7일 추이">
      <header className="flex items-center justify-between gap-3">
        <h3>최근 7일 추이</h3>
        <span className="diet-admin-weekly-legend">
          <span>
            <span
              className="diet-admin-weekly-legend-dot"
              style={{ background: "var(--color-chart-1, #6d955e)" }}
            />
            접수
          </span>
          <span>
            <span
              className="diet-admin-weekly-legend-dot"
              style={{ background: "var(--color-chart-2, #4a78c1)" }}
            />
            완료
          </span>
        </span>
      </header>

      <div ref={wrapperRef} className="diet-admin-weekly-chart">
        {size && (
          <BarChart
            width={size.w}
            height={size.h}
            data={data}
            margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
          >
            <CartesianGrid
              strokeDasharray="3 6"
              stroke="var(--color-border)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              tickFormatter={formatLabel}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              fontSize={11}
              stroke="var(--color-muted-foreground)"
              onClick={(payload: { value?: string } | undefined) => {
                if (payload?.value) handleLabelClick(payload.value);
              }}
              cursor="pointer"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              fontSize={11}
              stroke="var(--color-muted-foreground)"
              allowDecimals={false}
              width={28}
            />
            <Tooltip content={<WeeklyTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
            <Bar
              dataKey="pending"
              fill="var(--color-chart-1, #6d955e)"
              radius={[3, 3, 0, 0]}
              maxBarSize={20}
            />
            <Bar
              dataKey="completed"
              fill="var(--color-chart-2, #4a78c1)"
              radius={[3, 3, 0, 0]}
              maxBarSize={20}
            />
          </BarChart>
        )}
      </div>
    </section>
  );
}

interface TooltipPayload {
  active?: boolean;
  payload?: Array<{ payload: AdminDashboardWeeklyTrendPoint }>;
}

function WeeklyTooltip({ active, payload }: TooltipPayload) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground">{formatLabel(p.date)}</p>
      <p className="mt-0.5 tabular-nums text-foreground">
        접수 {p.pending}건 · 완료 {p.completed}건
      </p>
    </div>
  );
}
