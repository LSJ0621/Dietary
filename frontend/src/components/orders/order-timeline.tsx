// 주문 진행 timeline — 09-admin·08-orders-user 양쪽에서 재사용.
// 시맨틱 <ol aria-label> + 각 단계 <li>, 현재 단계는 aria-current="step" (08 §9 / 09 §9 접근성 공통).
//
// 분기:
//   pending/processing/completed → 정상 timeline 3단계(접수·처리 중·완료)
//   cancelled                    → 취소 박스 (timeline 대신)
//
// "현재 단계" 정의:
//   pending    → 접수 (다음 단계 = 처리 중)
//   processing → 처리 중
//   completed  → 완료
// 도달한 단계는 처리 중 상태가 done. 다음 단계는 muted.
//
// 사용자 시점(08-orders-user §5.6) — admin과 동일한 4단계·취소 박스를 그대로 쓰되,
// 취소 박스의 보조 카피만 다르다("이 시점의 책 내용은 그대로 남아있어요. 다시 주문할 수도 있어요.").
// → showCancelledHint props로 분기.

import { Check, CircleDashed, Clock, Package, X } from "lucide-react";
import type { OrderStatus } from "@/lib/types/order";

interface Props {
  status: OrderStatus;
  createdAt: string;
  processingAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  // true면 취소 박스 안에 사용자 시점 보조 카피 노출(08 §5.6).
  // admin 시점(09)에서는 false로 둠 — admin은 상태 박스만 단순 표시.
  showCancelledHint?: boolean;
}

interface Step {
  key: "received" | "processing" | "completed";
  label: string;
  // 단계가 도달한 시각 (없으면 null = 미도달)
  reachedAt: string | null;
}

// "4월 25일 17:33" — KST 표시 (BE-AD7 정정).
// `timeZone: 'Asia/Seoul'` 명시로 SSR/CSR hydration 결과 동일 보장.
const TIMELINE_STEP_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatStepTime(iso: string): string {
  const parts = TIMELINE_STEP_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")}월 ${get("day")}일 ${get("hour")}:${get("minute")}`;
}

export function OrderTimeline({
  status,
  createdAt,
  processingAt,
  completedAt,
  cancelledAt,
  showCancelledHint = false,
}: Props) {
  // ── 취소 분기 ──
  if (status === "cancelled") {
    return (
      <section className="diet-admin-timeline-card" aria-label="진행 상황">
        <header className="diet-admin-card-head">
          <h3>진행 상황</h3>
        </header>
        <div className="diet-admin-cancelled-box" role="status">
          <div className="diet-admin-cancelled-icon" aria-hidden="true">
            <X size={18} strokeWidth={1.8} />
          </div>
          <div>
            <p className="diet-admin-cancelled-title">취소된 주문</p>
            {cancelledAt && (
              <p className="diet-admin-cancelled-time tabular-nums">
                {formatStepTime(cancelledAt)}에 취소됐어요.
              </p>
            )}
            {showCancelledHint && (
              <p className="diet-admin-cancelled-hint">
                이 시점의 책 내용은 그대로 남아있어요. 다시 주문할 수도 있어요.
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  const steps: Step[] = [
    { key: "received", label: "접수", reachedAt: createdAt },
    { key: "processing", label: "처리 중", reachedAt: processingAt },
    { key: "completed", label: "완료", reachedAt: completedAt },
  ];

  // 현재 단계 인덱스 — "도달한 마지막 단계".
  const currentIdx = (() => {
    if (status === "completed") return 2;
    if (status === "processing") return 1;
    return 0;
  })();

  return (
    <section className="diet-admin-timeline-card" aria-label="진행 상황">
      <header className="diet-admin-card-head">
        <h3>진행 상황</h3>
      </header>
      <ol className="diet-admin-timeline" aria-label="주문 진행 단계">
        {steps.map((step, i) => {
          const reached = step.reachedAt !== null;
          const isCurrent = i === currentIdx;
          // CSS 분기 클래스: is-done / is-current / is-pending
          const stateClass = isCurrent
            ? "is-current"
            : reached
              ? "is-done"
              : "is-pending";
          const Icon = stepIcon(step.key, reached);
          return (
            <li
              key={step.key}
              className={`diet-admin-timeline-step ${stateClass}`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className="diet-admin-timeline-dot" aria-hidden="true">
                <Icon size={14} strokeWidth={1.8} />
              </span>
              <span className="diet-admin-timeline-label">{step.label}</span>
              <span className="diet-admin-timeline-time tabular-nums">
                {step.reachedAt ? formatStepTime(step.reachedAt) : "—"}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function stepIcon(
  key: Step["key"],
  reached: boolean,
): typeof Check {
  if (!reached) return CircleDashed;
  if (key === "received") return Check;
  if (key === "processing") return Package;
  if (key === "completed") return Check;
  return Clock;
}
