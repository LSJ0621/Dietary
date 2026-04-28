"use client";

// 05-entry — 폼 상태 통합 셸.
// 책임:
//   ① 폼 상태(weight·reflection·meals[4]) 단일 출처
//   ② dirty 체크(initial vs current 깊은 비교) → 취소/뒤로 시 확인 다이얼로그
//   ③ 사진 업로드 진행 카운트 → 저장 대기 게이트
//   ④ 빈 기록 클라이언트 검증 → 저장 disabled
//   ⑤ Cmd/Ctrl+S 단축키 (§7)
//   ⑥ 저장/삭제 결과 라우팅(referrer fallback)
//   ⑦ 서버 422 EMPTY_ENTRY 토스트 안전망(§5.5)
//
// react-hook-form + zod를 도입하지 않은 이유:
//   - 본 프로젝트의 기존 폼 패턴(book-preview/control-bar)이 useState 기반이라 일관성 우선
//   - meals 배열·이미지 업로드·dirty 가드 등 RHF 기본 동작과 정확히 맞지 않는 부분 多
//   - 의존성 추가 비용 vs 본 화면 단일 사용 — 트레이드오프상 useState로 충분
//   - frontend.md §5는 RHF "권장"이며 강제는 아님

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { DailyEntry, MealSlot, Project } from "@/lib/types/project";
import { MEAL_SLOT_ORDER, isMealEmpty } from "@/lib/types/project";
import type {
  EntryFormBody,
  EntryFormValues,
  MealFormValue,
} from "@/lib/types/entry-form";
import { emptyMeal } from "@/lib/types/entry-form";
import { BusinessError } from "@/lib/api/client";
import { deleteEntry, putEntry } from "@/lib/api/entry";
import { EntryFormHeader } from "./entry-form-header";
import { MealSlotInputCard } from "./meal-slot-input-card";
import { WeightReflectionCard } from "./weight-reflection-card";
import { EntryActionBar } from "./entry-action-bar";
import { EntryDeleteDialog } from "./entry-delete-dialog";

interface Props {
  project: Project;
  date: string;
  // null = NewEntry, 값 있으면 EditEntry
  initialEntry: DailyEntry | null;
}

// 진입 경로 fallback — 활성 → /project, 종료 → /history/{id} (§2)
function fallbackPath(project: Project): string {
  if (project.status === "completed") return `/history/${project.id}`;
  return "/project";
}

// 진입 시 referrer 캡처 — 같은 origin이면 사용, 아니면 fallback.
function pickBackPath(project: Project): string {
  if (typeof document === "undefined") return fallbackPath(project);
  const ref = document.referrer;
  if (!ref) return fallbackPath(project);
  try {
    const u = new URL(ref);
    if (u.origin !== window.location.origin) return fallbackPath(project);
    // 자기 자신으로의 referrer는 무한 루프 방지 — fallback.
    if (u.pathname === window.location.pathname) {
      return fallbackPath(project);
    }
    return `${u.pathname}${u.search}`;
  } catch {
    return fallbackPath(project);
  }
}

// DailyEntry → EntryFormValues. 4슬롯 보충(없는 슬롯은 emptyMeal).
function toFormValues(entry: DailyEntry | null): EntryFormValues {
  if (!entry) {
    return {
      weight: null,
      reflection: "",
      meals: MEAL_SLOT_ORDER.map((s) => emptyMeal(s)),
    };
  }
  const slotMap = new Map(entry.meals.map((m) => [m.slot, m]));
  return {
    weight: entry.weight,
    reflection: entry.reflection ?? "",
    meals: MEAL_SLOT_ORDER.map((s) => slotMap.get(s) ?? emptyMeal(s)),
  };
}

// 폼 빈 기록 — 4슬롯 6필드 모두 null + weight null + reflection 공백.
function isFormEmpty(v: EntryFormValues): boolean {
  if (v.weight !== null) return false;
  if (v.reflection.trim().length > 0) return false;
  return v.meals.every((m) => isMealEmpty(m));
}

// EntryFormValues → 서버 PUT 본문. 빈 슬롯은 제외(서버 cascade soft delete가 처리).
function toBody(v: EntryFormValues): EntryFormBody {
  return {
    weight: v.weight,
    reflection: v.reflection.trim() === "" ? null : v.reflection,
    meals: v.meals
      .filter((m) => !isMealEmpty(m))
      .map((m) => ({
        slot: m.slot,
        imagePath: m.imagePath,
        foodName: m.foodName,
        carbs: m.carbs,
        protein: m.protein,
        fat: m.fat,
        calories: m.calories,
      })),
  };
}

// 깊은 동등 비교 — meals 배열까지 6필드씩 비교.
function valuesEqual(a: EntryFormValues, b: EntryFormValues): boolean {
  if (a.weight !== b.weight) return false;
  if (a.reflection !== b.reflection) return false;
  for (let i = 0; i < a.meals.length; i++) {
    const m1 = a.meals[i];
    const m2 = b.meals[i];
    if (
      m1.slot !== m2.slot ||
      m1.imagePath !== m2.imagePath ||
      m1.foodName !== m2.foodName ||
      m1.carbs !== m2.carbs ||
      m1.protein !== m2.protein ||
      m1.fat !== m2.fat ||
      m1.calories !== m2.calories
    ) {
      return false;
    }
  }
  return true;
}

export function EntryFormShell({ project, date, initialEntry }: Props) {
  const router = useRouter();
  const mode: "new" | "edit" = initialEntry ? "edit" : "new";

  const initial = useMemo(() => toFormValues(initialEntry), [initialEntry]);
  const [values, setValues] = useState<EntryFormValues>(initial);
  const [saving, setSaving] = useState(false);
  // 슬롯별 사진 업로드 진행 카운트(0~4)
  const [uploadingMap, setUploadingMap] = useState<Record<MealSlot, boolean>>({
    breakfast: false,
    lunch: false,
    dinner: false,
    snack: false,
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  // 진입 시 referrer를 한 번만 캡처해서 보존 (이후 라우팅이 referrer를 덮어씌우는 것 방지)
  const backPathRef = useRef<string>(fallbackPath(project));
  // form ref — Cmd/Ctrl+S에서 requestSubmit으로 자연스러운 submit 트리거
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    backPathRef.current = pickBackPath(project);
  }, [project]);

  const dirty = !valuesEqual(initial, values);
  const isEmpty = isFormEmpty(values);
  const uploadingCount = Object.values(uploadingMap).filter(Boolean).length;

  // ── 슬롯 변경 ─────────────────────────────────────────────────
  const handleSlotChange = useCallback(
    (slot: MealSlot, next: MealFormValue) => {
      setValues((prev) => ({
        ...prev,
        meals: prev.meals.map((m) => (m.slot === slot ? next : m)),
      }));
    },
    [],
  );

  const handleSlotClear = useCallback((slot: MealSlot) => {
    setValues((prev) => ({
      ...prev,
      meals: prev.meals.map((m) => (m.slot === slot ? emptyMeal(slot) : m)),
    }));
  }, []);

  const handleSlotUploadingChange = useCallback(
    (slot: MealSlot, uploading: boolean) => {
      setUploadingMap((prev) => ({ ...prev, [slot]: uploading }));
    },
    [],
  );

  // ── 라우팅 ─────────────────────────────────────────────────────
  const navigateBack = useCallback(() => {
    router.push(backPathRef.current);
    router.refresh();
  }, [router]);

  const handleCancel = useCallback(() => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    navigateBack();
  }, [dirty, navigateBack]);

  // ── 저장 ───────────────────────────────────────────────────────
  // form onSubmit 핸들러 — Enter/버튼 클릭/단축키 모두 이 경로로 흐른다.
  const handleSave = useCallback(
    async (e?: React.FormEvent<HTMLFormElement>) => {
      e?.preventDefault();
      if (saving || uploadingCount > 0) return;
      if (isEmpty) {
        // 클라이언트 게이트는 disabled로 막혀 있지만 단축키·자연 submit 안전망
        toast.warning(
          "한 줄이라도 채워보세요. 모두 비워둔 채로는 남길 수 없어요.",
        );
        return;
      }
      setSaving(true);
      try {
        await putEntry(project.id, date, toBody(values));
        toast.success("오늘의 한 줄을 남겼어요.");
        navigateBack();
      } catch (err) {
        // 422 EMPTY_ENTRY — 서버 안전망(§5.5). 입력 보존.
        if (err instanceof BusinessError && err.code === "EMPTY_ENTRY") {
          toast.warning(err.message);
        } else {
          toast.error("저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
        }
      } finally {
        setSaving(false);
      }
    },
    [
      saving,
      uploadingCount,
      isEmpty,
      project.id,
      date,
      values,
      navigateBack,
    ],
  );

  // ── 삭제 ───────────────────────────────────────────────────────
  const handleDeleteConfirm = useCallback(async () => {
    try {
      await deleteEntry(project.id, date);
      toast.success("이 날의 기록을 지웠어요.");
      navigateBack();
    } catch {
      toast.error("삭제에 실패했어요. 잠시 후 다시 시도해 주세요.");
    }
  }, [project.id, date, navigateBack]);

  // ── 단축키 Cmd/Ctrl+S ─────────────────────────────────────────
  // form 자연 submit 경로로 통일 — requestSubmit이 onSubmit을 트리거.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── 렌더 ───────────────────────────────────────────────────────
  // 루트를 <form>으로 — 음식명/체중 input의 Enter 자연 submit + SR "form" 랜드마크.
  // noValidate: 브라우저 기본 검증 UI 대신 EntryActionBar의 hint·toast 메시지를 사용한다.
  return (
    <form
      ref={formRef}
      className="diet-entry-form"
      onSubmit={handleSave}
      noValidate
      aria-label="일일 기록 작성"
    >
      <EntryFormHeader
        project={project}
        date={date}
        mode={mode}
        onBack={handleCancel}
      />

      <section
        className="diet-entry-meals"
        aria-label="끼니 4슬롯"
      >
        {MEAL_SLOT_ORDER.map((slot) => {
          const meal = values.meals.find((m) => m.slot === slot)!;
          return (
            <MealSlotInputCard
              key={slot}
              projectId={project.id}
              date={date}
              slot={slot}
              value={meal}
              onChange={(next) => handleSlotChange(slot, next)}
              onClear={() => handleSlotClear(slot)}
              onUploadingChange={(u) => handleSlotUploadingChange(slot, u)}
            />
          );
        })}
      </section>

      <WeightReflectionCard
        weight={values.weight}
        reflection={values.reflection}
        onWeightChange={(w) => setValues((prev) => ({ ...prev, weight: w }))}
        onReflectionChange={(r) =>
          setValues((prev) => ({ ...prev, reflection: r }))
        }
      />

      <EntryActionBar
        mode={mode}
        saving={saving}
        isEmpty={isEmpty}
        uploadingCount={uploadingCount}
        onCancel={handleCancel}
        onDelete={() => setDeleteOpen(true)}
      />

      <EntryDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        date={date}
        onConfirm={handleDeleteConfirm}
      />

      {/* 변경 사항 폐기 확인 다이얼로그 — dirty + 취소/뒤로 클릭 시 노출 */}
      <Dialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>적은 내용을 두고 나가시겠어요?</DialogTitle>
            <DialogDescription>
              저장하지 않은 내용은 사라져요.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDiscardOpen(false)}
            >
              계속 작성
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setDiscardOpen(false);
                navigateBack();
              }}
            >
              나가기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
