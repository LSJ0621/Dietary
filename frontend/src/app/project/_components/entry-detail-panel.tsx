"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarOff, PenLine, Trash2 } from "lucide-react";
import type { DailyEntry, Project } from "@/lib/types/project";
import { MEAL_SLOT_ORDER, isMealEmpty } from "@/lib/types/project";
import { formatMonthDayWithDow, formatWeight } from "@/lib/format";
import { MealSlotCard } from "@/components/project/meal-slot-card";
import { deleteEntry } from "@/lib/api/project";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";

// 02-project §5.3 — 우측 상세 패널.
// EmptyDate(§5.3.1) 분기는 entry === null 일 때.
// 4슬롯 항상 표시 — 슬롯 자체가 비어 있으면 placeholder (MealSlotCard가 책임).

interface Props {
  project: Project;
  // null = EmptyDate (§5.3.1)
  entry: DailyEntry | null;
  selectedDate: string; // YYYY-MM-DD
  onDeleted: () => void;
}

export function EntryDetailPanel({
  project,
  entry,
  selectedDate,
  onDeleted,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  // 종료 프로젝트도 편집·삭제 가능 (PRD 02 §5 + FR-L1-P06, 05-entry §10).
  // ADR-0005 박제 정책상 원본 편집은 기존 주문 snapshot에 영향 없음.
  // 편집 라우트만 활성·종료를 분기 — 활성: /entries/{date}, 종료: /projects/{id}/entries/{date}.
  const isCompleted = project.status === "completed";
  const editHref = isCompleted
    ? `/projects/${project.id}/entries/${selectedDate}`
    : `/entries/${selectedDate}`;

  const handleConfirmDelete = async () => {
    await deleteEntry(project.id, selectedDate);
    onDeleted();
  };

  return (
    <article className="diet-entry-panel" aria-label="선택 날짜 기록">
      <header className="diet-entry-panel-head">
        <div>
          {/* h3 — 페이지 헤딩 위계상 SiteHeader(h1) > ProjectSummary(h2) > 패널(h3) */}
          <h3>{formatMonthDayWithDow(selectedDate)}</h3>
          {entry && (
            <p className="diet-entry-panel-sub">
              {entry.meals.filter((m) => !isMealEmpty(m)).length}끼 기록 · {" "}
              {entry.weight === null ? "체중 미기록" : formatWeight(entry.weight)}
            </p>
          )}
        </div>
      </header>

      {entry === null ? (
        <EmptyDate
          projectStart={project.startDate}
          projectEnd={project.endDate}
          selectedDate={selectedDate}
          editHref={editHref}
        />
      ) : (
        <>
          {/* 체중 + 편집/삭제 한 줄 — 모바일에서 시트 닫기 X와 헤더 오른쪽 영역 충돌 회피 */}
          <div className="diet-entry-meta-row">
            {entry.weight !== null && (
              <div className="diet-entry-row">
                <span className="diet-entry-row-label">체중</span>
                <span className="diet-entry-row-value">
                  {formatWeight(entry.weight)}
                </span>
              </div>
            )}
            <div className="diet-entry-panel-actions">
              <Link
                href={editHref}
                className="diet-entry-action-button"
                aria-label="이 날의 기록 편집"
              >
                <PenLine size={13} strokeWidth={1.7} />
                편집
              </Link>
              <button
                type="button"
                className="diet-entry-action-button is-danger"
                onClick={() => setConfirmOpen(true)}
                aria-label="이 날의 기록 삭제"
              >
                <Trash2 size={13} strokeWidth={1.7} />
                삭제
              </button>
            </div>
          </div>

          {entry.reflection !== null && entry.reflection.trim().length > 0 && (
            <div className="diet-entry-reflection">
              <span className="diet-entry-row-label">회고</span>
              <p>{entry.reflection}</p>
            </div>
          )}

          <div className="diet-meal-grid" aria-label="끼니 4슬롯">
            {MEAL_SLOT_ORDER.map((slot) => {
              const meal = entry.meals.find((m) => m.slot === slot) ?? {
                slot,
                imagePath: null,
                foodName: null,
                carbs: null,
                protein: null,
                fat: null,
                calories: null,
              };
              return <MealSlotCard key={slot} meal={meal} />;
            })}
          </div>
        </>
      )}

      <DeleteConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        date={selectedDate}
        onConfirm={handleConfirmDelete}
      />
    </article>
  );
}

function EmptyDate({
  projectStart,
  projectEnd,
  selectedDate,
  editHref,
}: {
  projectStart: string;
  projectEnd: string;
  selectedDate: string;
  editHref: string;
}) {
  const inRange = selectedDate >= projectStart && selectedDate <= projectEnd;
  // 활성·종료 모두 동일 — "이 날은 비어 있어요." + 기간 안이면 채워보기 CTA.
  // 종료 프로젝트도 편집 허용(05-entry §10) — 라우트만 활성/종료 분기 (editHref).
  return (
    <div className="diet-entry-empty">
      <CalendarOff size={28} strokeWidth={1.4} aria-hidden="true" />
      <p>이 날은 비어 있어요.</p>
      {inRange && (
        <Link href={editHref} className="diet-primary-button">
          이 날을 채워보기
        </Link>
      )}
    </div>
  );
}

