"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, CalendarRange } from "lucide-react";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

interface Props {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  coverImagePath: string | null;
}

export function ProjectHeadline({
  id,
  name,
  startDate,
  endDate,
  coverImagePath,
}: Props) {
  const cover = imageUrl(coverImagePath);

  return (
    <motion.div variants={fadeUp} className="group relative">
      <Link
        href={`/projects/${id}`}
        className="flex items-center gap-3 rounded-lg border border-border/80 bg-card/92 p-3 shadow-sm shadow-foreground/4 transition-all hover:-translate-y-px hover:border-foreground/20 sm:gap-4"
      >
        <div className="relative size-13 overflow-hidden rounded-md bg-muted ring-1 ring-foreground/8 sm:size-15">
          {cover ? (
            <Image
              src={cover}
              alt=""
              fill
              sizes="56px"
              className="object-cover"
              priority
            />
          ) : (
            <div className="size-full bg-secondary" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="inline-flex w-fit items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            진행 중
          </span>
          <span className="truncate text-base leading-tight font-semibold text-foreground sm:text-lg">
            {name}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
            <CalendarRange className="size-3.5" strokeWidth={1.7} />
            {formatPeriod(startDate, endDate)}
          </span>
        </div>

        <ArrowUpRight
          className="size-4 shrink-0 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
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
