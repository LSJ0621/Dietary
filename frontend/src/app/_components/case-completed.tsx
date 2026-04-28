"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, BookHeart, Plus } from "lucide-react";
import type { DashboardCompleted } from "@/lib/types/dashboard";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod, formatWeightDelta } from "@/lib/format";

interface Props {
  data: DashboardCompleted;
}

export function CaseCompleted({ data }: Props) {
  const { project } = data;
  const cover = imageUrl(project.coverImagePath);

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="mx-auto max-w-4xl space-y-5"
    >
      <motion.div variants={item} className="text-center">
        <p className="text-xs font-semibold text-primary">
          여정이 끝났어요
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-bold sm:text-4xl">
          책으로 남기시겠어요?
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          기록이 끝난 프로젝트를 미리보기로 확인하고
          <br className="hidden sm:block" />
          지금 상태 그대로 책으로 만들 수 있어요.
        </p>
      </motion.div>

      <motion.article
        variants={item}
        className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-sm shadow-foreground/4"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-secondary sm:aspect-[2/1]">
          {cover ? (
            <Image
              src={cover}
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 100vw, 768px"
              className="object-cover"
            />
          ) : (
            <div className="size-full bg-secondary" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-foreground/70 via-foreground/10 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6">
            <p className="text-2xl font-bold text-background sm:text-3xl">
              {project.name}
            </p>
            <p className="mt-1 text-sm text-background/80 tabular-nums">
              {formatPeriod(project.startDate, project.endDate)}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 divide-x divide-border/60">
          <div className="p-4 sm:p-5">
            <dt className="text-xs font-semibold text-muted-foreground">
              기록한 날
            </dt>
            <dd className="mt-2 text-2xl font-bold tabular-nums">
              {project.totalRecordedDays}일
            </dd>
          </div>
          <div className="p-4 sm:p-5">
            <dt className="text-xs font-semibold text-muted-foreground">
              체중 변화
            </dt>
            <dd className="mt-2 text-2xl font-bold tabular-nums text-chart-4">
              {formatWeightDelta(project.weightChange)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2 p-4 sm:flex-row sm:p-5">
          <Link
            href={`/orders/new?projectId=${project.id}`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-3 text-sm font-semibold text-background transition-colors hover:bg-primary"
          >
            <BookHeart className="size-4" strokeWidth={1.7} />
            책 미리보기
            <ArrowRight className="size-4" strokeWidth={1.7} />
          </Link>
          <Link
            href="/projects/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
          >
            <Plus className="size-4" strokeWidth={1.7} />
            새 프로젝트 시작
          </Link>
        </div>
      </motion.article>
    </motion.div>
  );
}

const container = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.1, delayChildren: 0.05 },
  },
};
const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" as const } },
};
