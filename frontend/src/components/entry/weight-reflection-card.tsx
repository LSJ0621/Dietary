"use client";

// 05-entry §5.3 — 체중 + 회고 카드.
// 회고 글자 수 카운터: 480 초과 시 강조. 30자 단위로 aria-live 발화 (디바운스).

import { useId, useEffect, useRef, useState } from "react";

const REFLECTION_MAX = 500;
const REFLECTION_WARN = 480;
const REFLECTION_LIVE_STEP = 30;

interface Props {
  weight: number | null;
  reflection: string;
  onWeightChange: (next: number | null) => void;
  onReflectionChange: (next: string) => void;
}

export function WeightReflectionCard({
  weight,
  reflection,
  onWeightChange,
  onReflectionChange,
}: Props) {
  const baseId = useId();
  const weightId = `${baseId}-weight`;
  const reflectionId = `${baseId}-reflection`;
  const counterId = `${baseId}-counter`;

  // 카운터 발화는 30자 단위 변경 시에만 — 매 글자 발화는 NVDA에서 잡음.
  // 480자 초과 시점부터는 매 변경 발화(경고 우선).
  const lastSpokenRef = useRef<number>(0);
  const [liveText, setLiveText] = useState<string>("");

  useEffect(() => {
    const cur = reflection.length;
    const lastSpoken = lastSpokenRef.current;
    const crossedStep =
      Math.floor(cur / REFLECTION_LIVE_STEP) !==
      Math.floor(lastSpoken / REFLECTION_LIVE_STEP);
    const inWarn = cur >= REFLECTION_WARN;

    if (crossedStep || (inWarn && cur !== lastSpoken)) {
      setLiveText(`${cur}자 / ${REFLECTION_MAX}자`);
      lastSpokenRef.current = cur;
    }
  }, [reflection]);

  const handleWeight = (raw: string) => {
    if (raw === "") {
      onWeightChange(null);
      return;
    }
    const n = Number(raw);
    if (Number.isNaN(n)) return;
    const clamped = n < 0 ? 0 : n;
    onWeightChange(Math.round(clamped * 10) / 10);
  };

  const overWarn = reflection.length >= REFLECTION_WARN;

  return (
    <section
      className="diet-entry-meta-card"
      aria-label="체중·회고"
    >
      <div className="diet-entry-meta-weight">
        <label htmlFor={weightId}>체중 (kg)</label>
        <input
          id={weightId}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.1"
          value={weight ?? ""}
          placeholder="예: 65.2"
          onChange={(e) => handleWeight(e.target.value)}
        />
      </div>

      <div className="diet-entry-meta-reflection">
        <label htmlFor={reflectionId}>회고</label>
        <textarea
          id={reflectionId}
          value={reflection}
          maxLength={REFLECTION_MAX}
          placeholder="오늘 한 줄 남겨볼까요?"
          rows={4}
          onChange={(e) => onReflectionChange(e.target.value)}
          aria-describedby={counterId}
        />
        <div className="diet-entry-meta-reflection-foot">
          <span
            id={counterId}
            className={
              overWarn
                ? "diet-entry-meta-counter is-warn"
                : "diet-entry-meta-counter"
            }
          >
            {reflection.length} / {REFLECTION_MAX}
          </span>
          {/* aria-live 영역 — 시각엔 숨김 (sr-only). 30자 단위 + 480자 초과 시 발화. */}
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveText}
          </span>
        </div>
      </div>
    </section>
  );
}
