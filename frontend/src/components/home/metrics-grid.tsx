"use client";

import { motion, useMotionValue, useTransform, animate } from "motion/react";
import { useEffect } from "react";
import { Activity, CalendarCheck2, Flame, Scale } from "lucide-react";
import { formatPercent, formatWeight, formatWeightDelta } from "@/lib/format";

interface Props {
  currentWeight: number | null;
  startWeight: number | null;
  weightChange: number | null;
  streak: number;
  recordedDays: number;
  totalDays: number;
  progressPercentage: number;
}

export function MetricsGrid(props: Props) {
  return (
    <motion.dl
      variants={fadeUp}
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      <Cell
        icon={Scale}
        label="현재 체중"
        valueLabel={formatWeight(props.currentWeight)}
        helper={
          props.startWeight !== null
            ? `시작 ${formatWeight(props.startWeight)}`
            : undefined
        }
      />
      <Cell
        icon={Activity}
        label="변화량"
        valueLabel={formatWeightDelta(props.weightChange)}
        animatedValue={props.weightChange ?? undefined}
        format={formatWeightDelta}
        accent
      />
      <Cell
        icon={Flame}
        label="연속 기록"
        valueLabel={`${props.streak}일`}
        animatedValue={props.streak}
        format={(n) => `${Math.round(n)}일`}
      />
      <Cell
        icon={CalendarCheck2}
        label="진행률"
        valueLabel={formatPercent(props.progressPercentage)}
        animatedValue={props.progressPercentage}
        format={(n) => formatPercent(n)}
        helper={`${props.recordedDays} / ${props.totalDays}일`}
      />
    </motion.dl>
  );
}

interface CellProps {
  icon: typeof Scale;
  label: string;
  valueLabel: string;
  helper?: string;
  animatedValue?: number;
  format?: (n: number) => string;
  accent?: boolean;
}

function Cell({
  icon: Icon,
  label,
  valueLabel,
  helper,
  animatedValue,
  format,
  accent,
}: CellProps) {
  return (
    <div className="rounded-lg border border-border/80 bg-card p-4 shadow-sm shadow-foreground/4 sm:p-5">
      <dt className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{label}</span>
        <Icon
          className={accent ? "size-4 text-chart-4" : "size-4 text-primary"}
          strokeWidth={1.7}
        />
      </dt>
      <dd
        className={[
          "mt-4 font-bold tabular-nums leading-none",
          accent ? "text-chart-4 text-2xl" : "text-foreground text-2xl",
        ].join(" ")}
      >
        {animatedValue !== undefined && format ? (
          <CountUp to={animatedValue} format={format} />
        ) : (
          valueLabel
        )}
      </dd>
      {helper && (
        <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
          {helper}
        </p>
      )}
    </div>
  );
}

function CountUp({ to, format }: { to: number; format: (n: number) => string }) {
  const mv = useMotionValue(0);
  const display = useTransform(mv, (v) => format(v));

  useEffect(() => {
    const controls = animate(mv, to, {
      duration: 0.9,
      ease: "easeOut",
    });
    return () => controls.stop();
  }, [mv, to]);

  return <motion.span>{display}</motion.span>;
}

const fadeUp = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } },
};
