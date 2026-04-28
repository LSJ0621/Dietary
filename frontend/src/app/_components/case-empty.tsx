"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { EmptyIllustration } from "@/components/home/empty-illustration";

export function CaseEmpty() {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="mx-auto flex max-w-3xl flex-col items-center rounded-lg border border-border/80 bg-card p-6 text-center shadow-sm shadow-foreground/4 sm:p-10"
    >
      <motion.div variants={item}>
        <EmptyIllustration />
      </motion.div>

      <motion.h1
        variants={item}
        className="mt-7 text-3xl leading-tight font-bold sm:text-4xl"
      >
        아직 시작한 다이어트 여정이 없어요
      </motion.h1>

      <motion.p
        variants={item}
        className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground"
      >
        첫 프로젝트를 만들고 오늘의 식단, 체중, 짧은 회고부터 남겨보세요.
        <br className="hidden sm:block" />
        기록은 가볍게 시작하고, 흐름은 홈에서 바로 확인할 수 있어요.
      </motion.p>

      <motion.div variants={item} className="mt-8">
        <Link
          href="/projects/new"
          className="inline-flex items-center gap-2 rounded-lg bg-foreground px-5 py-3 text-sm font-semibold text-background transition-colors hover:bg-primary"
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
