// 09-admin §5.7 — 요약 통계 카드.
// 04-book §5.2 표지 통계와 같은 필드. 카드 안에서 시작/마지막 체중·평균 칼로리·평균 매크로·기록 일수 노출.
//
// 필드가 null이면 그 행만 "—". 표지 미노출 정책과 달리 본 카드는 행 자체를 숨기지 않고 빈 표시 유지
// — 운영자가 "어떤 데이터가 빠졌는지" 한눈에 보는 게 중요.

import type { SnapshotCover, SnapshotSummary } from "@/lib/types/book-preview";
import { formatWeight, formatWeightDelta } from "@/lib/format";

interface Props {
  cover: SnapshotCover;
  summary: SnapshotSummary;
}

export function AdminOrderSummary({ cover, summary }: Props) {
  return (
    <section className="diet-admin-summary-card" aria-label="요약 통계">
      <header className="diet-admin-card-head">
        <h3>요약 통계</h3>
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
