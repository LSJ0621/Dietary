"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartPoint } from "@/lib/types/dashboard";
import { formatMonthDay } from "@/lib/format";

interface Props {
  data: ChartPoint[];
  startDate: string;
  endDate: string;
}

export function WeightChart({ data, startDate, endDate }: Props) {
  // ResponsiveContainer가 0×0 경고를 흘리는 문제를 피하기 위해
  // ResizeObserver로 직접 측정한 numeric 크기를 AreaChart에 직접 부여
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

  // x축 tick — 시작·중간·끝 3개만 노출
  const ticks =
    data.length > 0
      ? [data[0].date, data[Math.floor(data.length / 2)].date, data[data.length - 1].date]
      : [];

  // y축 도메인 — min/max에 여백
  const weights = data.map((d) => d.weight);
  const min = weights.length ? Math.min(...weights) - 0.6 : 0;
  const max = weights.length ? Math.max(...weights) + 0.6 : 1;

  return (
    <motion.section
      variants={fadeUp}
      className="overflow-hidden rounded-lg border border-border/80 bg-card p-5 shadow-sm shadow-foreground/4 sm:p-6"
      data-testid="weight-chart"
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-bold leading-none">
            체중의 흐름
          </h3>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {formatMonthDay(startDate)} - {formatMonthDay(endDate)}
          </p>
        </div>
        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          연결되지 않은 점은 기록이 없는 날
        </span>
      </header>

      <div ref={wrapperRef} className="mt-6 h-[248px] w-full sm:h-[288px]">
        {size && (
        <AreaChart
          width={size.w}
          height={size.h}
          data={data}
          margin={{ top: 8, right: 4, left: -28, bottom: 0 }}
        >
            <defs>
              <linearGradient id="weightArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 6"
              stroke="var(--color-border)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              ticks={ticks}
              tickFormatter={(v) => formatMonthDay(v)}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              fontSize={11}
              stroke="var(--color-muted-foreground)"
            />
            <YAxis
              domain={[min, max]}
              tickLine={false}
              axisLine={false}
              tick={false}
              width={20}
            />
            <Tooltip content={<DiaryTooltip />} cursor={{ stroke: "var(--color-border)", strokeDasharray: "2 4" }} />
            <Area
              type="monotone"
              dataKey="weight"
              stroke="var(--color-chart-1)"
              strokeWidth={2.2}
              connectNulls={false}
              fill="url(#weightArea)"
              dot={false}
              activeDot={{
                r: 4,
                fill: "var(--color-card)",
                stroke: "var(--color-chart-1)",
                strokeWidth: 2,
              }}
              animationDuration={900}
              animationEasing="ease-out"
            />
        </AreaChart>
        )}
      </div>
    </motion.section>
  );
}

interface TooltipPayload {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

function DiaryTooltip({ active, payload }: TooltipPayload) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg shadow-foreground/8">
      <p className="text-muted-foreground">
        {formatMonthDay(p.date)}
      </p>
      <p className="mt-0.5 font-medium tabular-nums text-foreground">
        {p.weight.toFixed(1)} kg
      </p>
    </div>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" as const } },
};
