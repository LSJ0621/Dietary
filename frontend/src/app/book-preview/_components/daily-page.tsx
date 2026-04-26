// 04-book-preview 일일 페이지 1장 (§5.3).
// 데스크탑 펼침 시 좌·우 2장 동시(부모가 두 번 렌더), 모바일 1장.
// 본 컴포넌트 자체는 인터랙션 없음 — 사진 클릭(라이트박스 진입)만 부모로 위임.

import type { SnapshotDailyPage } from "@/lib/types/book-preview";
import type { MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_ORDER } from "@/lib/types/project";
import { formatDateLong } from "@/lib/format";
import { MealPhotoCard } from "@/components/book-preview/meal-photo-card";

interface Props {
  page: SnapshotDailyPage;
  // 페이지 번호 (1-base) — 가장자리에 옅은 톤으로 표시
  pageNumber: number;
  // 책 제목 — 헤딩 위계(h2) 영속을 위해 sr-only로 모든 페이지에 노출.
  // 표지에는 시각적으로 h2가 있고, 일일/마지막 페이지에서도 SR엔 끊기지 않게 sr-only h2를 둠.
  bookTitle: string;
  // 사진 클릭 시 라이트박스를 띄우려면 페이지 인덱스 + 슬롯명을 부모가 알아야 함
  onPhotoClick: (slot: MealSlot) => void;
}

export function DailyPage({ page, pageNumber, bookTitle, onPhotoClick }: Props) {
  return (
    <article
      className="diet-book-page diet-book-daily"
      aria-label={`${page.date} 페이지`}
    >
      {/* 책 제목 sr-only h2 — 표지에서만 h2가 등장하고 일일 페이지는 h3로 점프하는 위계 단절을 방어 (UI/UX R3). */}
      <h2 className="sr-only">{bookTitle}</h2>
      <header className="diet-book-daily-head">
        <h3 className="diet-book-daily-date">{formatDateLong(page.date)}</h3>
        {page.weight !== null && (
          <span className="diet-book-daily-weight tabular-nums">
            {page.weight.toFixed(1)}kg
          </span>
        )}
      </header>

      {page.reflection && (
        <p className="diet-book-daily-reflection">{page.reflection}</p>
      )}

      <div className="diet-book-daily-meals">
        {MEAL_SLOT_ORDER.map((slot) => (
          <MealPhotoCard
            key={slot}
            slot={slot}
            meal={page.meals[slot]}
            onPhotoClick={() => onPhotoClick(slot)}
          />
        ))}
      </div>

      <span className="diet-book-daily-pagenum" aria-hidden="true">
        p.{pageNumber}
      </span>
    </article>
  );
}
