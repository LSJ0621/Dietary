"use client";

// 06-projects-form §5.3 — 책 이름 입력.
// 1~50자 + 카운터(N/50) + 시맨틱 <label htmlFor>.
// maxLength로 입력 단계 차단 (붙여넣기 포함). 빈 값 검증은 액션 바에서.

import { useId } from "react";

const NAME_MAX = 50;

interface Props {
  value: string;
  onChange: (next: string) => void;
}

export function ProjectNameInput({ value, onChange }: Props) {
  const inputId = useId();
  const len = value.length;
  const warn = len >= NAME_MAX - 5;

  return (
    <section
      className="projects-form-section"
      aria-labelledby={`${inputId}-label`}
    >
      {/* 헤딩 + 카운터 한 줄. 1라운드 회귀: input 안 absolute 카운터가 50자 도달 시 텍스트를 가렸음.
          헤딩 옆으로 분리해 입력 영역과 시각적 충돌 제거. */}
      <div className="projects-form-section-row">
        <h3 id={`${inputId}-label`} className="projects-form-section-title">
          이름
        </h3>
        <span
          className={
            warn
              ? "projects-form-counter is-warn"
              : "projects-form-counter"
          }
          aria-live="polite"
        >
          {len}/{NAME_MAX}
        </span>
      </div>
      <div className="projects-form-field">
        <label htmlFor={inputId} className="sr-only">
          책 이름
        </label>
        <input
          id={inputId}
          type="text"
          value={value}
          maxLength={NAME_MAX}
          placeholder="예: 2026 봄 다이어트"
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          required
        />
      </div>
    </section>
  );
}
