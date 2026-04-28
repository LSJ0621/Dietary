"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Camera, Check, NotebookPen, Pencil, Scale, Utensils } from "lucide-react";
import { formatDateLong } from "@/lib/format";

interface Props {
  today: { hasEntry: boolean; mealCount: number; hasWeight: boolean };
}

export function TodayCtaCard({ today }: Props) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const dateLabel = formatDateLong(todayIso);
  const isWritten = today.hasEntry;

  return (
    <motion.div variants={fadeUp}>
      <Link
        href={`/entries/${todayIso}`}
        className="group grid overflow-hidden rounded-lg border border-border/80 bg-card shadow-sm shadow-foreground/4 transition-all hover:-translate-y-0.5 hover:border-foreground/20 lg:grid-cols-[minmax(0,1fr)_280px]"
      >
        <div className="p-5 sm:p-7">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <NotebookPen className="size-4 text-primary" strokeWidth={1.8} />
            {isWritten ? "오늘의 한 줄" : "오늘"}
          </div>

          <p className="mt-2 text-sm tabular-nums text-muted-foreground">
            {dateLabel}
          </p>

          <h2 className="mt-5 max-w-xl text-3xl leading-tight font-bold text-foreground sm:text-4xl">
            {isWritten ? "오늘은 이렇게 보냈어요" : "오늘 어땠어요?"}
          </h2>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {isWritten
              ? "이미 남긴 끼니와 컨디션을 빠르게 확인하고, 빠진 내용만 가볍게 더해요."
              : "사진, 끼니, 체중, 짧은 회고를 한 화면에서 기록해요. 오래 붙잡지 않아도 흐름은 남습니다."}
          </p>

          {isWritten && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-medium">
                <Check className="size-3" strokeWidth={2} />
                끼니 {today.mealCount}개
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-medium">
                {today.hasWeight ? (
                  <>
                    <Check className="size-3" strokeWidth={2} />
                    체중 ✓
                  </>
                ) : (
                  <span className="text-muted-foreground/70">체중 미입력</span>
                )}
              </span>
            </div>
          )}

          <div className="mt-7 inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-3 text-sm font-semibold text-background transition-colors group-hover:bg-primary">
            {isWritten ? (
              <>
                <Pencil className="size-4" strokeWidth={1.7} />
                수정하기
              </>
            ) : (
              <>
                기록하기
                <ArrowRight className="size-4" strokeWidth={1.7} />
              </>
            )}
          </div>
        </div>

        <div className="border-t border-border/80 bg-muted/45 p-5 lg:border-l lg:border-t-0">
          <div className="grid h-full min-h-[152px] content-between gap-4">
            <div className="grid grid-cols-3 gap-2">
              <QuickItem icon={Camera} label="사진" done={isWritten} />
              <QuickItem icon={Utensils} label="끼니" done={today.mealCount > 0} />
              <QuickItem icon={Scale} label="체중" done={today.hasWeight} />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>오늘 기록</span>
                <span>{isWritten ? "진행 중" : "대기"}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${isWritten ? (today.hasWeight ? 100 : 72) : 12}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function QuickItem({
  icon: Icon,
  label,
  done,
}: {
  icon: typeof Camera;
  label: string;
  done: boolean;
}) {
  return (
    <span className="grid min-h-[72px] place-items-center gap-1 rounded-lg bg-card px-2 py-3 text-center text-xs font-medium text-muted-foreground ring-1 ring-border/70">
      <Icon
        className={done ? "size-5 text-primary" : "size-5 text-muted-foreground/55"}
        strokeWidth={1.7}
      />
      {label}
    </span>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: "easeOut" as const },
  },
};
