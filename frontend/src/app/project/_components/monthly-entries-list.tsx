"use client";

import Image from "next/image";
import Link from "next/link";
import type { EntryListItem } from "@/lib/types/project";
import { formatMonthDayWithDow } from "@/lib/format";
import { imageUrl } from "@/lib/imageUrl";

// 02-project §5.4 — "이 달의 기록" 리스트 (달력 종속).
// 카드 클릭 → 좌측 달력 셀 동기화 + 우측 패널 갱신 (URL `?date=` 갱신은 상위 책임).

interface Props {
  // 현재 표시 월 ("YYYY-MM")
  month: string;
  items: EntryListItem[]; // 이미 필터된 상태
  selectedDate: string | null;
  // 이번 달이 오늘이 속한 달인지 — "오늘을 기록하기" CTA 노출 조건
  isCurrentMonth: boolean;
  onSelectDate: (date: string) => void;
}

export function MonthlyEntriesList({
  month,
  items,
  selectedDate,
  isCurrentMonth,
  onSelectDate,
}: Props) {
  const monthLabel = monthLabelOf(month);

  return (
    <section className="diet-month-entries" aria-labelledby="month-entries-title">
      <header className="diet-month-entries-head">
        <h2 id="month-entries-title">
          {monthLabel}의 기록 {items.length}개
        </h2>
      </header>

      {items.length === 0 ? (
        <div className="diet-month-entries-empty">
          <p>이 달은 아직 비어 있어요. 한 줄을 남겨볼까요?</p>
          {isCurrentMonth && (
            <Link
              href={`/entries/${todayIso()}`}
              className="diet-primary-button"
            >
              오늘을 기록하기
            </Link>
          )}
        </div>
      ) : (
        <ul className="diet-month-entries-grid">
          {items.map((item) => {
            // imageUrl이 null·undefined를 둘 다 반환할 수 있어 한 번에 string 좁힘.
            // next/image src에 빈 문자열이 들어가면 dev 경고/런타임 에러 — 한 곳에서 가공.
            // BE-P1 firstMeal 객체 모양 사용 (legacy firstMealImagePath 제거 — 평탄화 필드 dead).
            const cardImg = item.firstMeal?.imagePath
              ? imageUrl(item.firstMeal.imagePath)
              : null;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectDate(item.date)}
                  className={
                    item.date === selectedDate
                      ? "diet-month-entries-card is-selected"
                      : "diet-month-entries-card"
                  }
                  aria-pressed={item.date === selectedDate}
                  aria-label={`${formatMonthDayWithDow(item.date)} 상세 보기`}
                >
                  <div className="diet-month-entries-card-img">
                    {cardImg ? (
                      <Image
                        src={cardImg}
                        alt=""
                        width={240}
                        height={160}
                        sizes="(max-width: 768px) 50vw, 220px"
                      />
                    ) : (
                      <div
                        className="diet-month-entries-card-placeholder"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="diet-month-entries-card-body">
                    <header>
                      <strong>{formatMonthDayWithDow(item.date)}</strong>
                      <span>{item.mealCount}끼</span>
                    </header>
                    <p>
                      {item.reflection ?? "사진으로만 남긴 하루."}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function monthLabelOf(month: string): string {
  const [, m] = month.split("-");
  return `${Number(m)}월`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
