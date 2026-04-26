"use client";

// 05-entry §5.2 — 끼니 슬롯 1개 입력 카드.
// 사진 업로드 + 음식명 + 매크로 4종 + "이 슬롯 비우기".
// 모든 입력은 nullable. 빈 슬롯은 저장 시점에 서버 전송에서 제외.

import { useId } from "react";
import { Coffee, Cookie, Eraser, Soup, UtensilsCrossed } from "lucide-react";
import type { MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_LABEL } from "@/lib/types/project";
import type { MealFormValue } from "@/lib/types/entry-form";
import { PhotoUploader } from "./photo-uploader";

const SLOT_ICON: Record<MealSlot, typeof Coffee> = {
  breakfast: Coffee,
  lunch: UtensilsCrossed,
  dinner: Soup,
  snack: Cookie,
};

const FOOD_NAME_MAX = 100;

interface Props {
  projectId: string;
  date: string;
  slot: MealSlot;
  value: MealFormValue;
  onChange: (next: MealFormValue) => void;
  onClear: () => void;
  onUploadingChange: (uploading: boolean) => void;
}

export function MealSlotInputCard({
  projectId,
  date,
  slot,
  value,
  onChange,
  onClear,
  onUploadingChange,
}: Props) {
  const Icon = SLOT_ICON[slot];
  const label = MEAL_SLOT_LABEL[slot];
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const carbsId = `${baseId}-carbs`;
  const proteinId = `${baseId}-protein`;
  const fatId = `${baseId}-fat`;
  const calId = `${baseId}-cal`;

  const foodNameLen = (value.foodName ?? "").length;

  // 숫자 입력 — 빈 문자열은 null, 음수는 0으로 클램프 (§7).
  const handleNumber = (
    field: "carbs" | "protein" | "fat" | "calories",
    raw: string,
  ) => {
    if (raw === "") {
      onChange({ ...value, [field]: null });
      return;
    }
    const n = Number(raw);
    if (Number.isNaN(n)) return;
    const clamped = n < 0 ? 0 : n;
    // 매크로(g)는 소수 1자리, 칼로리는 정수
    const rounded =
      field === "calories"
        ? Math.round(clamped)
        : Math.round(clamped * 10) / 10;
    onChange({ ...value, [field]: rounded });
  };

  return (
    <section
      className="diet-entry-slot-card"
      aria-labelledby={`${baseId}-label`}
    >
      <header className="diet-entry-slot-head">
        <div className="diet-entry-slot-title">
          <Icon size={14} strokeWidth={1.7} />
          {/* h3 — 페이지 위계: h1 인사말(SiteHeader) / h2 책제목·날짜(EntryFormHeader) / h3 슬롯명 */}
          <h3 id={`${baseId}-label`} className="diet-entry-slot-label">
            {label}
          </h3>
        </div>
        <button
          type="button"
          className="diet-entry-slot-clear"
          onClick={onClear}
          aria-label={`${label} 슬롯 비우기`}
        >
          <Eraser size={12} strokeWidth={1.7} />이 슬롯 비우기
        </button>
      </header>

      <PhotoUploader
        projectId={projectId}
        date={date}
        slot={slot}
        slotLabel={label}
        imagePath={value.imagePath}
        onUploaded={(p) => onChange({ ...value, imagePath: p })}
        onRemoved={() => onChange({ ...value, imagePath: null })}
        onUploadingChange={onUploadingChange}
      />

      <div className="diet-entry-slot-fields">
        <div className="diet-entry-slot-field">
          <label htmlFor={nameId}>음식명</label>
          <input
            id={nameId}
            type="text"
            inputMode="text"
            value={value.foodName ?? ""}
            maxLength={FOOD_NAME_MAX}
            placeholder="무엇을 드셨나요?"
            onChange={(e) =>
              onChange({
                ...value,
                foodName: e.target.value === "" ? null : e.target.value,
              })
            }
          />
          <span
            className={
              foodNameLen >= FOOD_NAME_MAX - 10
                ? "diet-entry-slot-counter is-warn"
                : "diet-entry-slot-counter"
            }
            aria-live="polite"
          >
            {foodNameLen}/{FOOD_NAME_MAX}
          </span>
        </div>

        <div className="diet-entry-slot-macros">
          <MacroField
            id={carbsId}
            label="탄수화물 (g)"
            value={value.carbs}
            step="0.1"
            onChange={(v) => handleNumber("carbs", v)}
          />
          <MacroField
            id={proteinId}
            label="단백질 (g)"
            value={value.protein}
            step="0.1"
            onChange={(v) => handleNumber("protein", v)}
          />
          <MacroField
            id={fatId}
            label="지방 (g)"
            value={value.fat}
            step="0.1"
            onChange={(v) => handleNumber("fat", v)}
          />
          <MacroField
            id={calId}
            label="칼로리 (kcal)"
            value={value.calories}
            step="1"
            onChange={(v) => handleNumber("calories", v)}
          />
        </div>
      </div>
    </section>
  );
}

interface MacroFieldProps {
  id: string;
  label: string;
  value: number | null;
  step: string;
  onChange: (raw: string) => void;
}

function MacroField({ id, label, value, step, onChange }: MacroFieldProps) {
  return (
    <div className="diet-entry-slot-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={value ?? ""}
        placeholder="0"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
