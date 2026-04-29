"use client";

// 06-projects-form §5.4 — 기간 입력.
// 두 date input + endDate < startDate 즉시 인라인 메시지 + (편집) 422 RANGE_SHRINK_ORPHANS_RECORDS 안전망.
// shrinkAffected 동봉 시 인라인 메시지로 "기록 N개가 함께 삭제됨"을 미리 알림.
// 실제 확인은 폼 셸의 ConfirmShrinkDeletesDialog에서 진행한다.
// `aria-live="polite"`로 안전망 메시지를 SR이 부드럽게 알림.

import { useId } from "react";
import type { ShrinkAffected } from "@/lib/types/project-form";

interface Props {
  startDate: string;
  endDate: string;
  // 422 응답이 동반한 영향받는 기록 정보 — 인라인 안내 메시지 노출.
  shrinkAffected: ShrinkAffected | null;
  onChange: (next: { startDate: string; endDate: string }) => void;
}

export function ProjectPeriodInput({
  startDate,
  endDate,
  shrinkAffected,
  onChange,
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

      {/* 422 안전망 — 잘려나갈 기록 수 미리 안내. 저장 시 다이얼로그가 한 번 더 확인. */}
      {shrinkAffected && !orderViolation && (
        <p
          className="projects-form-shrink-banner"
          role="status"
          aria-live="polite"
        >
          이 기간으로 줄이면 기록{" "}
          <strong>{shrinkAffected.affectedEntryCount}개</strong>가 함께
          삭제돼요. 저장하면 한 번 더 확인할게요.
        </p>
      )}
    </section>
  );
}
