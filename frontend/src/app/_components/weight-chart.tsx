"use client";

import { useMemo, useRef, useState } from "react";
import type { ChartPoint } from "@/lib/types/dashboard";
import { formatMonthDay } from "@/lib/format";

// docs/screens/01-home.md §5.A.5 — 체중 변화 차트.
// 호버 시 마우스에 가장 가까운 점이 활성화되고 단일 포인트 툴팁(날짜·체중) 표시.
// 활성 포인트에 세로 가이드 라인 + 채워진 동그라미.
// 탭으로 표시 구간(전체/3개월/1개월) 전환 — 추가 API 호출 없이 클라이언트 슬라이스.

interface Props {
  data: ChartPoint[];
}

const VB_W = 840;
const VB_H = 220;
const PAD_L = 32;
const PAD_R = 32;
const PAD_T = 28;
const PAD_B = 28;

type RangeKey = "all" | "3m" | "1m";

const RANGE_LABEL: Record<RangeKey, string> = {
  all: "전체",
  "3m": "3개월",
  "1m": "1개월",
};

const RANGE_DAYS: Record<RangeKey, number | null> = {
  all: null,
  "3m": 90,
  "1m": 30,
};

export function WeightChart({ data }: Props) {
  const [range, setRange] = useState<RangeKey>("all");

  // 탭에 따라 데이터 슬라이스 — 마지막 점 기준으로 N일 이내만
  const visible = useMemo(() => sliceByRange(data, range), [data, range]);

  return (
    <div className="diet-chart-card">
      <div className="diet-section-head">
        <div>
          <h2>체중 변화</h2>
          <span>(kg)</span>
        </div>
        <div className="diet-tabs" role="tablist" aria-label="기간">
          {(Object.keys(RANGE_LABEL) as RangeKey[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={range === k}
              className={range === k ? "is-active" : ""}
              onClick={() => setRange(k)}
            >
              {RANGE_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      <ChartSvg data={visible} />
    </div>
  );
}

function sliceByRange(data: ChartPoint[], range: RangeKey): ChartPoint[] {
  const days = RANGE_DAYS[range];
  if (days === null || data.length === 0) return data;
  const last = new Date(`${data[data.length - 1].date}T00:00:00`);
  const cutoff = new Date(last);
  cutoff.setDate(cutoff.getDate() - days);
  return data.filter((d) => new Date(`${d.date}T00:00:00`) >= cutoff);
}

function ChartSvg({ data }: { data: ChartPoint[] }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  // 기본 활성 = 가장 최근 점. 호버 시 그 인덱스로 갱신.
  const [hovered, setHovered] = useState<number | null>(null);
  const geometry = useMemo(() => buildGeometry(data), [data]);

  if (data.length === 0 || !geometry) {
    return (
      <svg
        className="diet-weight-chart"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        role="img"
        aria-label="체중 변화 차트"
      >
        <text x={VB_W / 2} y={VB_H / 2} textAnchor="middle">
          아직 펼칠 곡선이 없어요.
        </text>
      </svg>
    );
  }

  const { points, path, yLabels, xTickIndices } = geometry;
  const activeIndex = hovered ?? data.length - 1;
  const active = points[activeIndex];
  const activeEntry = data[activeIndex];

  // 툴팁 위치 — 활성 점 우측 기본, 우측을 벗어나면 좌측으로 자동 플립
  const tooltipW = 86;
  const tooltipH = 50;
  const tooltipPad = 12;
  const flipLeft = active[0] + tooltipPad + tooltipW > VB_W - PAD_R;
  const tooltipX = flipLeft ? active[0] - tooltipPad - tooltipW : active[0] + tooltipPad;
  const tooltipY = Math.max(active[1] - tooltipH - 6, PAD_T - 4);

  // 마우스 좌표를 viewBox 좌표로 정확 변환 — getScreenCTM 사용 (preserveAspectRatio 무관)
  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const inv = ctm.inverse();
    const local = pt.matrixTransform(inv);
    let nearest = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(points[i][0] - local.x);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = i;
      }
    }
    setHovered(nearest);
  };

  const handleLeave = () => {
    // 호버 해제 시 가장 최근 점으로 복귀 (정적으로도 정보가 보이도록)
    setHovered(null);
  };

  const desc = `${formatMonthDay(data[0].date)} ${data[0].weight.toFixed(1)}kg에서 ${formatMonthDay(data[data.length - 1].date)} ${data[data.length - 1].weight.toFixed(1)}kg까지`;

  return (
    <svg
      ref={svgRef}
      className="diet-weight-chart"
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`체중 변화 차트 — ${desc}`}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {/* 가로 그리드 */}
      {yLabels.map((l) => (
        <line key={`g-${l.label}`} x1={PAD_L} x2={VB_W - PAD_R} y1={l.y} y2={l.y} />
      ))}
      {/* y 라벨 */}
      {yLabels.map((l) => (
        <text key={`t-${l.label}`} x={8} y={l.y + 4}>
          {l.label}
        </text>
      ))}

      {/* 활성 포인트 세로 가이드 라인 */}
      <line x1={active[0]} x2={active[0]} y1={PAD_T} y2={VB_H - PAD_B} className="vertical" />

      {/* 라인 */}
      <path d={path} />

      {/* 점 — 활성 점은 더 크게 + 흰 테두리 */}
      {points.map(([px, py], i) => (
        <circle
          key={i}
          cx={px}
          cy={py}
          r={i === activeIndex ? 4.6 : 3.2}
          opacity={i === activeIndex ? 1 : 0.95}
        />
      ))}

      {/* 툴팁 */}
      <g className="diet-chart-tooltip" transform={`translate(${tooltipX}, ${tooltipY})`}>
        <rect x="0" y="0" width={tooltipW} height={tooltipH} rx="8" />
        <text x="12" y="20">{formatMonthDay(activeEntry.date)}</text>
        <text x="12" y="38" className="weight">{activeEntry.weight.toFixed(1)} kg</text>
      </g>

      {/* x 라벨 — 시작·중간·끝 */}
      {xTickIndices.map((idx, i) => (
        <text
          key={`x-${idx}-${i}`}
          x={i === 0 ? PAD_L : i === xTickIndices.length - 1 ? VB_W - PAD_R : VB_W / 2}
          y={VB_H - 6}
          className="date"
          textAnchor={i === 0 ? "start" : i === xTickIndices.length - 1 ? "end" : "middle"}
        >
          {formatMonthDay(data[idx].date)}
        </text>
      ))}
    </svg>
  );
}

function buildGeometry(data: ChartPoint[]) {
  if (data.length === 0) return null;

  const weights = data.map((d) => d.weight);
  const min = Math.min(...weights) - 0.6;
  const max = Math.max(...weights) + 0.6;
  const innerW = VB_W - PAD_L - PAD_R;
  const innerH = VB_H - PAD_T - PAD_B;

  const x = (i: number) => PAD_L + (i / Math.max(data.length - 1, 1)) * innerW;
  const y = (w: number) => PAD_T + ((max - w) / (max - min)) * innerH;

  const points: ReadonlyArray<readonly [number, number]> = data.map(
    (d, i) => [x(i), y(d.weight)] as const,
  );

  const path = points
    .map(([px, py], i) => `${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`)
    .join(" ");

  const yLabels = Array.from({ length: 5 }, (_, k) => {
    const w = max - ((max - min) * k) / 4;
    return { y: PAD_T + (k / 4) * innerH, label: w.toFixed(1) };
  });

  // 데이터 양이 적으면 시작/끝만, 충분하면 시작·중간·끝
  const xTickIndices =
    data.length >= 3
      ? [0, Math.floor(data.length / 2), data.length - 1]
      : data.length === 2
        ? [0, 1]
        : [0];

  return { points, path, yLabels, xTickIndices };
}
