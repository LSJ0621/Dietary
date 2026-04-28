"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, BookHeart, Loader } from "lucide-react";

interface Props {
  recordedDays: number;
  projectId: string;
  inProgressOrderId: string | null;
}

export function BookCta({ recordedDays, projectId, inProgressOrderId }: Props) {
  const hasInProgress = inProgressOrderId !== null;

  return (
    <motion.div variants={fadeUp}>
      <Link
        href={
          hasInProgress
            ? `/orders/${inProgressOrderId}`
            : `/orders/new?projectId=${projectId}`
        }
        className="group flex items-center gap-3 rounded-lg border border-border/80 bg-card px-4 py-4 shadow-sm shadow-foreground/4 transition-all hover:-translate-y-px hover:border-foreground/20"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
          {hasInProgress ? (
            <Loader className="size-4 animate-spin" strokeWidth={1.7} style={{ animationDuration: "3s" }} />
          ) : (
            <BookHeart className="size-4" strokeWidth={1.7} />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-foreground">
            {hasInProgress
              ? "진행 중인 주문이 있어요"
              : `지금까지 ${recordedDays}일치, 책으로 미리보기`}
          </span>
          <span className="text-xs text-muted-foreground">
            {hasInProgress
              ? "어디까지 왔는지 살펴보세요"
              : "주문하면 그 시점의 내용이 책에 박제돼요"}
          </span>
        </div>
        <ArrowRight
          className="size-4 shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-foreground"
          strokeWidth={1.5}
        />
      </Link>
    </motion.div>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } },
};
