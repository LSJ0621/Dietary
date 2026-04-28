"use client";

import dynamic from "next/dynamic";
import { motion } from "motion/react";
import type { DashboardActive, RecentEntry } from "@/lib/types/dashboard";
import { ProjectHeadline } from "@/components/home/project-headline";
import { TodayCtaCard } from "@/components/home/today-cta-card";
import { MetricsGrid } from "@/components/home/metrics-grid";
import { RecentEntriesSlider } from "@/components/home/recent-entries-slider";
import { BookCta } from "@/components/home/book-cta";

// recharts는 SSR 시점에 컨테이너 크기 0이라 경고 발생 — 클라이언트에서만 렌더
const WeightChart = dynamic(
  () => import("@/components/home/weight-chart").then((m) => m.WeightChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[336px] w-full animate-pulse rounded-lg bg-card ring-1 ring-foreground/8 sm:h-[360px]" />
    ),
  },
);

interface Props {
  data: DashboardActive;
  recentEntries: RecentEntry[];
}

export function CaseActive({ data, recentEntries }: Props) {
  const { project, metrics } = data;
  // 명세 §5.A.2 — "오늘 기록" 카드는 라우팅 + 한 줄 안내만. mealCount/hasWeight 등 보조 칩은
  // 노출하지 않으므로 BE-H1 recordedToday 만으로 today 표시 상태를 구성한다.
  // (today-cta-card 는 v2 레이아웃에서 추가 칩을 가지지만, 본 화면에선 비활성 — false 고정)
  const today = {
    hasEntry: metrics.recordedToday,
    mealCount: 0,
    hasWeight: false,
  };
  // BE-H4 hasUnprocessedOrder 만으로는 주문 ID 가 없다. book-cta 는 ID 기반 라우팅을 요구하므로
  // 미처리 주문이 있어도 본 화면에선 항상 /orders 목록으로 보낸다(= ID 노출 시점까지 null).
  // 명세 §5.A.6.2 — "주문 보러 가기" 라우트는 /orders 가 단일 진실.
  const inProgressOrderId: string | null = null;

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start"
    >
      <div className="lg:col-span-2">
        <ProjectHeadline {...project} />
      </div>

      <div className="lg:col-span-2">
        <TodayCtaCard today={today} />
      </div>

      <div className="lg:col-span-2">
        <MetricsGrid
          currentWeight={metrics.currentWeight}
          startWeight={metrics.startWeight}
          weightChange={metrics.weightChange}
          streak={metrics.streak}
          recordedDays={metrics.recordedDays}
          totalDays={metrics.totalDays}
          progressPercentage={metrics.progressPercentage}
        />
      </div>

      <div className="min-w-0">
        <WeightChart
          data={metrics.chart}
          startDate={project.startDate}
          endDate={project.endDate}
        />
      </div>

      <div className="min-w-0">
        <RecentEntriesSlider entries={recentEntries} />
      </div>

      <div className="lg:col-span-2">
        <BookCta
          recordedDays={metrics.recordedDays}
          projectId={project.id}
          inProgressOrderId={inProgressOrderId}
        />
      </div>
    </motion.div>
  );
}

const container = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.05,
    },
  },
};
