// 04-book-preview 일일 페이지 1장 (§5.3).
// 데스크탑 펼침 시 좌·우 2장 동시(부모가 두 번 렌더), 모바일 1장.
// 본 컴포넌트 자체는 인터랙션 없음 — 사진 클릭(라이트박스 진입)만 부모로 위임.

import type { SnapshotDailyPage } from "@/lib/types/book-preview";
import type { Meal, MealSlot } from "@/lib/types/project";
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
  // "전날" 체중 — 같은 미리보기 구간에서 가장 최근에 weight가 기록된 페이지의 값.
  // 비교 대상이 없으면 null → 변화량 미표시. 구간 첫 페이지나 그 이전이 모두 비어 있을 때 null.
  previousWeight: number | null;
  // 사진 클릭 시 라이트박스를 띄우려면 페이지 인덱스 + 슬롯명을 부모가 알아야 함
  onPhotoClick: (slot: MealSlot) => void;
}

export function DailyPage({
  page,
  pageNumber,
  bookTitle,
  previousWeight,
  onPhotoClick,
}: Props) {
  const dailyTotal = formatDailyTotal(page.meals);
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
            {previousWeight !== null && (
              <small className="diet-book-daily-delta">
                {formatBookWeightDelta(page.weight - previousWeight)}
              </small>
            )}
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

      <footer className="diet-book-daily-foot">
        <strong className="diet-book-daily-foot-label">오늘의 합계</strong>
        <span className="diet-book-daily-foot-line tabular-nums">
          {dailyTotal}
        </span>
      </footer>

      <span className="diet-book-daily-pagenum" aria-hidden="true">
        p.{pageNumber}
      </span>
    </article>
  );
}

// 책 톤에 맞춰 ▼/▲ 시각 신호로 표시. lib/format.ts의 formatWeightDelta는
// "+1.5 kg" 형태(다른 화면용)라 분위기가 달라 별도 정의.
function formatBookWeightDelta(diff: number): string {
  // 반올림 결과가 0이면 "유지" — 0.05kg 미만 변동은 측정 노이즈로 간주.
  if (Math.abs(diff) < 0.05) return "유지";
  const arrow = diff < 0 ? "▼" : "▲";
  return `${arrow}${Math.abs(diff).toFixed(1)}kg`;
}

// 그날 4끼의 매크로·칼로리 합계 한 줄. 전부 비어 있으면 "기록 없음".
// 일부 매크로만 빈 경우 그 항목만 "—" 표기 (참고용).
function formatDailyTotal(meals: SnapshotDailyPage["meals"]): string {
  const slots: (Meal | null)[] = [
    meals.breakfast,
    meals.lunch,
    meals.dinner,
    meals.snack,
  ];
  const sum = (key: "carbs" | "protein" | "fat" | "calories") => {
    let total = 0;
    let any = false;
    for (const m of slots) {
      if (m && m[key] !== null) {
        total += m[key] as number;
        any = true;
      }
    }
    return any ? total : null;
  };
  const carbs = sum("carbs");
  const protein = sum("protein");
  const fat = sum("fat");
  const calories = sum("calories");
  if (
    carbs === null &&
    protein === null &&
    fat === null &&
    calories === null
  ) {
    return "기록 없음";
  }
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const macro = (label: string, v: number | null) =>
    v === null ? `${label} —` : `${label} ${round1(v)}g`;
  return [
    macro("탄수", carbs),
    macro("단백", protein),
    macro("지방", fat),
    calories === null ? "— kcal" : `${Math.round(calories)} kcal`,
  ].join(" · ");
}
