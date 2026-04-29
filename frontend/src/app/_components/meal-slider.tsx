"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { RecentEntry } from "@/lib/types/dashboard";
import { imageUrl } from "@/lib/imageUrl";
import { formatMonthDay } from "@/lib/format";

// docs/screens/01-home.md §5.A.3 — 최근 기록 슬라이더.
// 화살표는 가로 스크롤 컨테이너의 scrollLeft를 한 카드 폭만큼 이동.
// 양 끝에서는 화살표 disabled 처리해 dead button 회피.

interface Props {
  entries: RecentEntry[];
}

export function MealSlider({ entries }: Props) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateBounds = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateBounds();
    const el = trackRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateBounds, { passive: true });
    const ro = new ResizeObserver(updateBounds);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", updateBounds);
      ro.disconnect();
    };
  }, [updateBounds, entries.length]);

  const scroll = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    // 한 번에 카드 두 장(약) — 자연스러운 페이지 단위 이동
    const step = Math.max(el.clientWidth * 0.5, 200);
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  if (entries.length === 0) {
    const todayIso = new Date().toISOString().slice(0, 10);
    return (
      <section className="diet-recent-card" aria-labelledby="recent-title">
        <h2 id="recent-title">최근에 남긴 페이지</h2>
        <div className="diet-recent-empty">
          <p>아직 펼쳐진 페이지가 없어요. 오늘부터 한 줄 남겨볼까요?</p>
          <Link href={`/entries/${todayIso}`} className="diet-primary-button">
            오늘을 기록하기
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="diet-recent-card" aria-labelledby="recent-title">
      <h2 id="recent-title">최근에 남긴 페이지</h2>
      <button
        type="button"
        className="diet-slide-button left"
        aria-label="이전 기록"
        onClick={() => scroll(-1)}
        disabled={!canPrev}
      >
        <ChevronLeft size={18} strokeWidth={1.7} />
      </button>
      <div className="diet-meal-list" ref={trackRef}>
        {entries.map((entry) => (
          <MealCard key={entry.id} entry={entry} />
        ))}
      </div>
      <button
        type="button"
        className="diet-slide-button right"
        aria-label="다음 기록"
        onClick={() => scroll(1)}
        disabled={!canNext}
      >
        <ChevronRight size={18} strokeWidth={1.7} />
      </button>
    </section>
  );
}

function MealCard({ entry }: { entry: RecentEntry }) {
  const img = imageUrl(entry.firstMeal?.imagePath);
  return (
    <Link
      href={`/entries/${entry.date}`}
      className="diet-meal-card"
      style={{ textDecoration: "none", color: "inherit" }}
    >
      <div className="diet-meal-meta">
        <strong>{formatMonthDay(entry.date)}</strong>
        <span>{entry.mealCount}끼</span>
      </div>
      {img ? (
        <Image src={img} alt="" width={200} height={147} />
      ) : (
        <div
          aria-hidden="true"
          style={{ width: "100%", aspectRatio: 1.36, background: "#eee5d6" }}
        />
      )}
      <p>{entry.reflection ?? "사진으로만 남긴 하루."}</p>
    </Link>
  );
}
