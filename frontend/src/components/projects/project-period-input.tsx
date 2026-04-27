"use client";

// 06-projects-form §5.4 — 기간 입력.
// 두 date input + endDate < startDate 즉시 인라인 메시지 + (편집) 422 RANGE_SHRINK_ORPHANS_RECORDS 안전망.
// shrinkError 동봉 시 인라인 메시지 + 자동 보정 버튼.
// `aria-live="polite"`로 안전망 메시지를 SR이 부드럽게 알림.

import { useId } from "react";
import { Wand2 } from "lucide-react";
import type { MinimumRange } from "@/lib/types/project-form";

interface Props {
  startDate: string;
  endDate: string;
  // 422 응답이 동반한 minimumRange — 인라인 안전망 메시지 + 자동 보정 버튼 노출.
  shrinkError: MinimumRange | null;
  onChange: (next: { startDate: string; endDate: string }) => void;
  onAutoFix: (range: MinimumRange) => void;
}

export function ProjectPeriodInput({
  startDate,
  endDate,
  shrinkError,
  onChange,
  onAutoFix,
}: Props) {
  const baseId = useId();
  const startId = `${baseId}-start`;
  const endId = `${baseId}-end`;

  // 클라이언트 즉시 검증 — endDate가 있고 startDate보다 이전이면 인라인 안내.
  const orderViolation =
    startDate && endDate && endDate < startDate
      ? "종료일은 시작일보다 빠를 수 없어요."
      : null;

  return (
    <section
      className="projects-form-section"
      aria-labelledby={`${baseId}-label`}
    >
      <h3 id={`${baseId}-label`} className="projects-form-section-title">
        기간
      </h3>
      <div className="projects-form-period">
        <div className="projects-form-field">
          <label htmlFor={startId} className="projects-form-field-label">
            시작일
          </label>
          <input
            id={startId}
            type="date"
            value={startDate}
            onChange={(e) => onChange({ startDate: e.target.value, endDate })}
            required
          />
        </div>
        <span className="projects-form-period-sep" aria-hidden="true">
          ~
        </span>
        <div className="projects-form-field">
          <label htmlFor={endId} className="projects-form-field-label">
            종료일
          </label>
          <input
            id={endId}
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => onChange({ startDate, endDate: e.target.value })}
            required
          />
        </div>
      </div>

      {/* 클라이언트 즉시 검증 메시지 — 우선 노출 */}
      {orderViolation && (
        <p className="projects-form-inline-error" role="alert">
          {orderViolation}
        </p>
      )}

      {/* 422 안전망 — minimumRange 동봉 시 자동 보정 버튼 함께 노출 */}
      {shrinkError && !orderViolation && (
        <div className="projects-form-shrink-banner" aria-live="polite">
          <p className="projects-form-shrink-text">
            기록이 있는 날짜 바깥으로는 줄일 수 없어요.{" "}
            <strong>
              {shrinkError.startDate} ~ {shrinkError.endDate}
            </strong>{" "}
            범위 안에서 다시 골라 주세요.
          </p>
          <button
            type="button"
            className="projects-form-shrink-fix"
            onClick={() => onAutoFix(shrinkError)}
          >
            <Wand2 size={13} strokeWidth={1.7} />
            안전한 범위로 맞추기
          </button>
        </div>
      )}
    </section>
  );
}
