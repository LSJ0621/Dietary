// 04-book-preview 표지 우하단의 75x40px 미니 라인 차트.
// 홈 weight-chart는 호버·툴팁·축 라벨이 들어 있어 무겁다 — 책 표지에 들어갈
// 보조 시각화는 단순 SVG path가 적합. 별도 컴포넌트로 분리.
//
// frontend.md §3 — 인터랙션 없는 leaf는 Server Component로 둘 수 있다.
// (호버·상태 없음 → "use client" 불필요)

import type { SnapshotSummary } from "@/lib/types/book-preview";

const VB_W = 150;
const VB_H = 80;
const PAD = 4;

interface Props {
  series: SnapshotSummary["weightSeries"];
  // 접근성 — 표지가 함께 노출하는 시작/마지막 체중 카피와 동일 정보를 aria-label로
  startWeight: number | null;
  endWeight: number | null;
}

export function MiniWeightChart({ series, startWeight, endWeight }: Props) {
  // 1점 이하면 곡선이 무의미. 책 메타포에 빈 공간보다는 작은 캡션이 더 자연스럽다.
  if (series.length < 2) {
    return (
      <span className="diet-book-mini-empty" aria-label="체중 변화 정보 없음">
        곡선 없음
      </span>
    );
  }
  const weights = series.map((s) => s.weight);
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  // 모두 같은 값이면 0으로 나누기 — 1로 보정해 평선
  const range = max - min || 1;
  const innerW = VB_W - PAD * 2;
  const innerH = VB_H - PAD * 2;
  const stepX = innerW / Math.max(series.length - 1, 1);
  const points = series.map(
    (s, i) => [PAD + i * stepX, PAD + ((max - s.weight) / range) * innerH] as const,
  );
  const path = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");

  // 시작 → 마지막 점 강조 (작은 점 2개)
  const first = points[0];
  const last = points[points.length - 1];

  const ariaLabel =
    startWeight !== null && endWeight !== null
      ? `체중 변화 라인 — 시작 ${startWeight.toFixed(1)}kg에서 마지막 ${endWeight.toFixed(1)}kg`
      : "체중 변화 라인";

  return (
    <svg
      className="diet-book-mini-chart"
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel}
    >
      <path d={path} />
      <circle cx={first[0]} cy={first[1]} r={2.4} className="endpoint" />
      <circle cx={last[0]} cy={last[1]} r={2.4} className="endpoint" />
    </svg>
  );
}
