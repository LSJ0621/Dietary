"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Loader, Plus } from "lucide-react";
import type { DashboardOrderInProgress } from "@/lib/types/dashboard";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

interface Props {
  data: DashboardOrderInProgress;
}

const STATUS_LABEL: Record<DashboardOrderInProgress["inProgressOrder"]["status"], string> = {
  pending: "접수",
  processing: "처리 중",
};

const STATUS_DESC: Record<DashboardOrderInProgress["inProgressOrder"]["status"], string> = {
  pending: "곧 처리가 시작될 거예요",
  processing: "지금 책으로 만들고 있어요",
};

export function CaseOrderInProgress({ data }: Props) {
  const { project, inProgressOrder } = data;
  const cover = imageUrl(project.coverImagePath);

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="mx-auto max-w-3xl space-y-5"
    >
      <motion.div variants={item} className="text-center">
        <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Loader className="size-3 animate-spin" strokeWidth={2} style={{ animationDuration: "3s" }} />
          {STATUS_LABEL[inProgressOrder.status]}
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-bold sm:text-4xl">
          주문이 진행 중이에요
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          {STATUS_DESC[inProgressOrder.status]}.
          <br className="hidden sm:block" />
          현재 어디까지 왔는지 살펴볼 수 있어요.
        </p>
      </motion.div>

      <motion.article
        variants={item}
        className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-sm shadow-foreground/4"
      >
        <Link
          href={`/orders/${inProgressOrder.id}`}
          className="group flex items-center gap-4 p-4 transition-colors hover:bg-muted/70 sm:p-5"
        >
          <div className="relative size-20 overflow-hidden rounded-lg bg-secondary ring-1 ring-foreground/8 sm:size-24">
            {cover ? (
              <Image
                src={cover}
                alt=""
                fill
                sizes="96px"
                className="object-cover"
              />
            ) : (
              <div className="size-full bg-secondary" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold text-foreground">
              {project.name}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {formatPeriod(project.startDate, project.endDate)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              주문 번호 · {inProgressOrder.id.slice(-6)}
            </p>
          </div>
          <ArrowRight
            className="size-4 shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-foreground"
            strokeWidth={1.5}
          />
        </Link>
      </motion.article>

      <motion.div variants={item} className="flex justify-center">
        <Link
          href="/projects/new"
          className="inline-flex items-center gap-2 rounded-lg bg-card px-4 py-3 text-sm font-semibold text-muted-foreground ring-1 ring-border transition-colors hover:text-foreground"
        >
          <Plus className="size-4" strokeWidth={1.7} />새 프로젝트 시작
        </Link>
      </motion.div>
    </motion.div>
  );
}

const container = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};
const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" as const } },
};
