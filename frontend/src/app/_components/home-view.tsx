"use client";

import { MotionConfig } from "motion/react";
import type { DashboardResponse, RecentEntry } from "@/lib/types/dashboard";
import { CaseActive } from "./case-active";
import { CaseCompleted } from "./case-completed";
import { CaseEmpty } from "./case-empty";
import { CaseOrderInProgress } from "./case-order-in-progress";

interface Props {
  data: DashboardResponse;
  recentEntries: RecentEntry[];
}

export function HomeView({ data, recentEntries }: Props) {
  return (
    <MotionConfig reducedMotion="user">
      {data.state === "active" ? (
        <CaseActive data={data} recentEntries={recentEntries} />
      ) : data.state === "empty" ? (
        <CaseEmpty />
      ) : data.hasUnprocessedOrder ? (
        <CaseOrderInProgress data={data} />
      ) : (
        <CaseCompleted data={data} />
      )}
    </MotionConfig>
  );
}
