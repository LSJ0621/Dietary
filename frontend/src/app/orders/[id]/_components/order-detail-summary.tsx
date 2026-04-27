// 08-orders-user §5.7 — 사용자 시점 요약 카드.
// admin과의 차이: weightSeries는 사용자 시점 응답에 없음(§5.7) — 표시 X. 평균만 노출.
//
// 필드 null 처리는 admin-order-summary와 동일 — "—" 단일 카피.

import type { SnapshotCover, SnapshotSummary } from "@/lib/types/book-preview";
import { formatWeight, formatWeightDelta } from "@/lib/format";

interface Props {
  cover: SnapshotCover;
  summary: SnapshotSummary;
}

export function OrderDetailSummary({ cover, summary }: Props) {
  return (
    <section className="diet-admin-summary-card" aria-label="요약">
      <header className="diet-admin-card-head">
        <h3>요약</h3>
      </header>
      <dl className="diet-admin-summary-list">
        <div className="diet-admin-summary-row">
          <dt>체중 변화</dt>
          <dd className="tabular-nums">
            {formatWeight(cover.startWeight)} → {formatWeight(cover.endWeight)}
            {summary.weightChange !== null && (
              <span className="diet-admin-summary-delta">
                ({formatWeightDelta(summary.weightChange)})
              </span>
            )}
          </dd>
        </div>
        <div className="diet-admin-summary-row">
          <dt>평균 칼로리</dt>
          <dd className="tabular-nums">
            {summary.averageCalories === null
              ? "—"
              : `${summary.averageCalories} kcal/일`}
          </dd>
        </div>
        <div className="diet-admin-summary-row">
          <dt>평균 매크로</dt>
          <dd className="tabular-nums">
            탄 {macro(summary.averageMacros.carbs)}g · 단 {macro(summary.averageMacros.protein)}g · 지 {macro(summary.averageMacros.fat)}g
          </dd>
        </div>
        <div className="diet-admin-summary-row">
          <dt>기록 일수</dt>
          <dd className="tabular-nums">{summary.totalRecordedDays}일</dd>
        </div>
      </dl>
    </section>
  );
}

function macro(v: number | null): string {
  return v === null ? "—" : String(v);
}
