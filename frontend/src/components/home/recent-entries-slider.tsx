"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, UtensilsCrossed } from "lucide-react";
import type { RecentEntry } from "@/lib/types/dashboard";
import { imageUrl } from "@/lib/imageUrl";
import { formatMonthDay } from "@/lib/format";

interface Props {
  entries: RecentEntry[];
}

export function RecentEntriesSlider({ entries }: Props) {
  if (entries.length === 0) return null;

  return (
    <motion.section
      variants={fadeUp}
      className="rounded-lg border border-border/80 bg-card p-5 shadow-sm shadow-foreground/4 sm:p-6"
    >
      <header className="flex items-baseline justify-between">
        <h3 className="text-base font-bold">
          최근에 남긴 페이지
        </h3>
        <Link
          href="/entries"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          전체 보기
          <ArrowRight className="size-3.5" strokeWidth={1.7} />
        </Link>
      </header>

      <div className="-mx-5 mt-4 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
        <ul className="flex w-max snap-x snap-mandatory gap-3 pb-1">
          {entries.map((e, idx) => (
            <EntryCard key={e.id} entry={e} priority={idx === 0} />
          ))}
        </ul>
      </div>
    </motion.section>
  );
}

function EntryCard({ entry, priority }: { entry: RecentEntry; priority?: boolean }) {
  const img = imageUrl(entry.firstMeal?.imagePath);

  return (
    <li className="snap-start">
      <Link
        href={`/entries/${entry.date}`}
        className="group flex w-40 flex-col overflow-hidden rounded-lg border border-border/70 bg-background transition-all hover:-translate-y-0.5 hover:border-foreground/20 sm:w-44"
      >
        <div className="relative aspect-square overflow-hidden bg-secondary">
          {img ? (
            <Image
              src={img}
              alt=""
              fill
              sizes="(max-width: 640px) 176px, 192px"
              priority={priority}
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="grid size-full place-items-center bg-gradient-to-br from-secondary to-muted">
              <UtensilsCrossed
                className="size-8 text-muted-foreground/40"
                strokeWidth={1.2}
              />
            </div>
          )}
          <div className="absolute right-2 top-2 rounded-full bg-card/92 px-2 py-0.5 text-[10px] font-semibold text-foreground/80 backdrop-blur-sm tabular-nums">
            끼니 {entry.mealCount}
          </div>
        </div>
        <div className="flex flex-col gap-1 p-3">
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {formatMonthDay(entry.date)}
          </span>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {entry.reflection ?? "회고 없이, 사진만 남긴 날."}
          </p>
        </div>
      </Link>
    </li>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" as const } },
};
