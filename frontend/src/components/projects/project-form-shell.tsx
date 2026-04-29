"use client";

// 06-projects-form — 폼 상태 통합 셸 (생성·편집 공용).
// 책임:
//   ① 폼 상태(name·startDate·endDate·coverImagePath) 단일 출처
//   ② dirty 체크(initial vs current 깊은 비교) → 취소/뒤로 시 확인 다이얼로그
//   ③ 표지 업로드 진행 → 저장 대기 게이트
//   ④ 클라이언트 검증(이름·기간 순서·1~50자) → 저장 disabled 사유
//   ⑤ Cmd/Ctrl+S 단축키 (§7)
//   ⑥ 저장/닫기 결과 라우팅(referrer fallback + revalidate)
//   ⑦ 서버 422 RANGE_SHRINK_ORPHANS_RECORDS — affectedEntryCount/affectedDates를 받아 ConfirmShrinkDeletesDialog 자동 오픈, 확인 시 confirmShrinkDeletes:true로 재호출
//   ⑧ 서버 409 ACTIVE_PROJECT_ALREADY_EXISTS 사후 분기 — NewBlocked로 교체
//
// react-hook-form + zod 미도입: 05-entry와 동일 사유.
//   - 본 프로젝트 기존 폼(book-preview/control-bar/entry-form-shell)이 useState 기반이라 일관성 우선
//   - 폼 단순(이름·시작·종료·표지) — useState로 충분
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
import type { Project } from "@/lib/types/project";
import type {
  ProjectFormValues,
  ShrinkAffected,
} from "@/lib/types/project-form";
import { BusinessError } from "@/lib/api/client";
import {
  closeProject,
  createProject,
  getActiveProject,
  updateProject,
} from "@/lib/api/project";
import { ProjectFormHeader } from "./project-form-header";
import { CoverUploader } from "./cover-uploader";
import { ProjectNameInput } from "./project-name-input";
import { ProjectPeriodInput } from "./project-period-input";
import { ProjectActionBar } from "./project-action-bar";
import { CloseProjectDialog } from "./close-project-dialog";
import { ConfirmShrinkDeletesDialog } from "./confirm-shrink-deletes-dialog";
import { NewBlockedCard } from "./new-blocked-card";

interface Props {
  // null이면 NewMode, 값 있으면 EditMode
  initialProject: Project | null;
}

const NAME_MAX = 50;
const NAME_MIN = 1;

// Project → 폼 값. New 모드면 빈 값.
function toFormValues(project: Project | null): ProjectFormValues {
  if (!project) {
    return { name: "", startDate: "", endDate: "", coverImagePath: null };
  }
  return {
    name: project.name,
    startDate: project.startDate,
    endDate: project.endDate,
    coverImagePath: project.coverImagePath,
  };
}

function valuesEqual(a: ProjectFormValues, b: ProjectFormValues): boolean {
  return (
    a.name === b.name &&
    a.startDate === b.startDate &&
    a.endDate === b.endDate &&
    a.coverImagePath === b.coverImagePath
  );
}

// 클라이언트 검증 — 통과면 null. 실패면 첫 사유 1개를 반환 (액션 바 hint).
function validateForm(v: ProjectFormValues): string | null {
  const trimmed = v.name.trim();
  if (trimmed.length < NAME_MIN) return "책 이름을 적어주세요.";
  if (trimmed.length > NAME_MAX) return `이름은 ${NAME_MAX}자까지 적을 수 있어요.`;
  if (!v.startDate) return "시작일을 골라주세요.";
  if (!v.endDate) return "종료일을 골라주세요.";
  if (v.endDate < v.startDate) return "종료일은 시작일보다 빠를 수 없어요.";
  return null;
}

// 이탈 fallback — 활성 → /project, 종료 → /history/{id}, 신규 → /
function fallbackPath(project: Project | null): string {
  if (!project) return "/";
  return project.status === "completed" ? `/history/${project.id}` : "/project";
}

// 진입 시 referrer 캡처 — 같은 origin이면 사용, 아니면 fallback (entry-form-shell과 동일 정책).
function pickBackPath(project: Project | null): string {
  if (typeof document === "undefined") return fallbackPath(project);
  const ref = document.referrer;
  if (!ref) return fallbackPath(project);
  try {
    const u = new URL(ref);
    if (u.origin !== window.location.origin) return fallbackPath(project);
    if (u.pathname === window.location.pathname) return fallbackPath(project);
    return `${u.pathname}${u.search}`;
  } catch {
    return fallbackPath(project);
  }
}

export function ProjectFormShell({ initialProject }: Props) {
  const router = useRouter();
  const mode: "new" | "edit" = initialProject ? "edit" : "new";

  const initial = useMemo(() => toFormValues(initialProject), [initialProject]);
  const [values, setValues] = useState<ProjectFormValues>(initial);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // 422 RANGE_SHRINK_ORPHANS_RECORDS 안전망 상태 — 서버에서 받은 영향받는 기록 정보.
  // 사용자가 기간을 다시 바꾸거나 다이얼로그 확인을 마치면 null로 리셋.
  const [shrinkAffected, setShrinkAffected] =
    useState<ShrinkAffected | null>(null);
  // 확인 다이얼로그 open 상태 — 422 응답을 받으면 자동으로 true.
  const [confirmShrinkOpen, setConfirmShrinkOpen] = useState(false);

  // 409 ACTIVE_PROJECT_ALREADY_EXISTS 사후 분기 — 저장 시 받으면 NewBlocked로 교체.
  // detail에 활성 책의 id가 없을 수 있어, 진입 시 RSC 사전 차단이 정 경로.
  // 본 분기는 "RSC 캐시 후 다른 탭에서 책 만든 경우"의 폴백.
  const [forcedBlocked, setForcedBlocked] = useState<string | null>(null);

  const [closeOpen, setCloseOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  // 진입 시 referrer 한 번만 캡처. 이후 라우팅이 referrer를 덮어씌우는 것 방지.
  const backPathRef = useRef<string>(fallbackPath(initialProject));
  // form ref — Cmd/Ctrl+S에서 requestSubmit으로 자연스러운 submit 트리거
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    backPathRef.current = pickBackPath(initialProject);
  }, [initialProject]);

  const dirty = !valuesEqual(initial, values);
  const validationError = validateForm(values);
  const showCloseButton = mode === "edit" && initialProject?.status === "active";

  // ── 폼 변경 ────────────────────────────────────────────────────
  const handleNameChange = useCallback((name: string) => {
    setValues((prev) => ({ ...prev, name }));
  }, []);

  const handlePeriodChange = useCallback(
    (next: { startDate: string; endDate: string }) => {
      setValues((prev) => ({ ...prev, ...next }));
      // 사용자가 기간을 바꾸면 이전 422 안전망은 더 이상 유효하지 않음.
      // 다이얼로그가 열려 있을 일은 거의 없지만 안전망으로 같이 닫는다.
      if (shrinkAffected) setShrinkAffected(null);
      if (confirmShrinkOpen) setConfirmShrinkOpen(false);
    },
    [shrinkAffected, confirmShrinkOpen],
  );

  const handleCoverUploaded = useCallback((path: string) => {
    setValues((prev) => ({ ...prev, coverImagePath: path }));
  }, []);

  const handleCoverRemoved = useCallback(() => {
    setValues((prev) => ({ ...prev, coverImagePath: null }));
  }, []);

  // ── 라우팅 ─────────────────────────────────────────────────────
  const navigateTo = useCallback(
    (path: string) => {
      router.push(path);
      router.refresh();
    },
    [router],
  );

  const navigateBack = useCallback(() => {
    navigateTo(backPathRef.current);
  }, [navigateTo]);

  const handleCancel = useCallback(() => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    navigateBack();
  }, [dirty, navigateBack]);

  // ── 저장 (생성 또는 편집) ───────────────────────────────────────
  const handleSave = useCallback(
    async (e?: React.FormEvent<HTMLFormElement>) => {
      e?.preventDefault();
      if (saving || uploading) return;
      if (validationError) {
        toast.warning(validationError);
        return;
      }

      setSaving(true);
      try {
        if (mode === "new") {
          const created = await createProject({
            name: values.name.trim(),
            startDate: values.startDate,
            endDate: values.endDate,
            coverImagePath: values.coverImagePath,
          });
          toast.success(`'${created.name}' 책을 시작했어요.`);
          // 생성 후 활성 → 홈 케이스 A로 (§2 이탈 표)
          navigateTo("/");
        } else if (initialProject) {
          // 변경된 필드만 본문에 — 백엔드가 EMPTY_PATCH_BODY를 던지지 않도록 한 개라도 다르면 PATCH.
          const body = diffPatch(initial, values);
          if (Object.keys(body).length === 0) {
            // dirty 가드가 잡았어야 하지만 안전망.
            toast.info("바뀐 내용이 없어요.");
            return;
          }
          const updated = await updateProject(initialProject.id, body);
          toast.success("책을 수정했어요.");
          // 활성 → /project, 종료 → /history/{id} (§2 이탈 표)
          navigateTo(
            updated.status === "active"
              ? "/project"
              : `/history/${updated.id}`,
          );
        }
      } catch (err) {
        if (err instanceof BusinessError) {
          await handleBusinessError(err);
        } else {
          toast.error("저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
        }
      } finally {
        setSaving(false);
      }
    },
    [
      saving,
      uploading,
      validationError,
      mode,
      values,
      initial,
      initialProject,
      navigateTo,
    ],
  );

  // 다이얼로그에서 "지우고 줄이기" — 같은 본문에 confirmShrinkDeletes:true 합쳐 PATCH 재호출.
  // 단순화를 위해 dirty 본문은 diffPatch로 다시 계산. 200 응답이면 평소 라우팅.
  const handleConfirmShrinkDeletes = useCallback(async () => {
    if (!initialProject || saving) return;
    const body = diffPatch(initial, values);
    setSaving(true);
    try {
      const updated = await updateProject(initialProject.id, {
        ...body,
        confirmShrinkDeletes: true,
      });
      toast.success("책을 수정했어요.");
      setShrinkAffected(null);
      setConfirmShrinkOpen(false);
      navigateTo(
        updated.status === "active" ? "/project" : `/history/${updated.id}`,
      );
    } catch (err) {
      if (err instanceof BusinessError) {
        await handleBusinessError(err);
      } else {
        toast.error("저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setSaving(false);
    }
    // handleBusinessError는 컴포넌트 내부 함수라 closure로 항상 최신 — deps에 추가 불필요.
  }, [initialProject, saving, initial, values, navigateTo]);

  // 422·409 ErrorCode 분기 — 기간 축소 확인 다이얼로그 / NewBlocked 사후 전환.
  async function handleBusinessError(err: BusinessError): Promise<void> {
    if (err.code === "RANGE_SHRINK_ORPHANS_RECORDS") {
      const detail = err.detail as
        | { affectedEntryCount?: number; affectedDates?: string[] }
        | undefined;
      if (
        detail &&
        typeof detail.affectedEntryCount === "number" &&
        Array.isArray(detail.affectedDates)
      ) {
        setShrinkAffected({
          affectedEntryCount: detail.affectedEntryCount,
          affectedDates: detail.affectedDates,
        });
        setConfirmShrinkOpen(true);
        return;
      }
      // detail 누락 시 폴백 — 일반 토스트로 떨어트림.
      toast.error(err.message);
      return;
    }
    if (err.code === "ACTIVE_PROJECT_ALREADY_EXISTS") {
      // NewBlockedCard "지금 책 닫기"는 정확한 활성 ID가 필요함(closeProject가 ID 매치 검증).
      // 옛 코드는 placeholder 문자열을 박아 닫기 동작이 PROJECT_NOT_FOUND로 실패했음.
      // 사후 분기 시 즉시 활성 프로젝트를 한 번 더 fetch해 정확한 ID로 카드 렌더.
      // fetch 실패 시에는 NewBlocked 진입을 포기하고 일반 에러 토스트로 떨어진다 — 잘못된 ID로 진입해 닫기가 또 실패하는 순환을 차단.
      try {
        const active = await getActiveProject();
        if (active) {
          setForcedBlocked(active.id);
          toast.warning(err.message);
          return;
        }
      } catch {
        // 활성 조회 실패 — 일반 에러 처리로 떨어트림.
      }
      toast.error(err.message);
      return;
    }
    toast.error(err.message);
  }

  // ── 책 닫기 ────────────────────────────────────────────────────
  const handleCloseProject = useCallback(async () => {
    if (!initialProject) return;
    try {
      await closeProject(initialProject.id);
      toast.success("책을 닫았어요. 새 책을 시작할 수 있어요.");
      navigateTo("/");
    } catch (err) {
      const msg =
        err instanceof BusinessError
          ? err.message
          : "책 닫기에 실패했어요.";
      toast.error(msg);
    }
  }, [initialProject, navigateTo]);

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

  // ── 사후 NewBlocked 분기 ───────────────────────────────────────
  if (forcedBlocked) {
    return <NewBlockedCard activeProjectId={forcedBlocked} />;
  }

  // ── 렌더 ───────────────────────────────────────────────────────
  return (
    <form
      ref={formRef}
      className="projects-form"
      onSubmit={handleSave}
      noValidate
      aria-label={mode === "new" ? "새 책 시작" : "책 편집"}
    >
      <ProjectFormHeader
        mode={mode}
        status={initialProject?.status}
        onBack={handleCancel}
      />

      <section
        className="projects-form-section"
        aria-labelledby="projects-form-cover-label"
      >
        <h3
          id="projects-form-cover-label"
          className="projects-form-section-title"
        >
          표지
        </h3>
        <CoverUploader
          imagePath={values.coverImagePath}
          name={values.name}
          onUploaded={handleCoverUploaded}
          onRemoved={handleCoverRemoved}
          onUploadingChange={setUploading}
        />
      </section>

      <ProjectNameInput value={values.name} onChange={handleNameChange} />

      <ProjectPeriodInput
        startDate={values.startDate}
        endDate={values.endDate}
        shrinkAffected={shrinkAffected}
        onChange={handlePeriodChange}
      />

      <ProjectActionBar
        mode={mode}
        showCloseButton={!!showCloseButton}
        saving={saving}
        uploading={uploading}
        disabledReason={validationError}
        onCancel={handleCancel}
        onCloseProject={() => setCloseOpen(true)}
      />

      <CloseProjectDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        onConfirm={handleCloseProject}
      />

      <ConfirmShrinkDeletesDialog
        open={confirmShrinkOpen}
        onOpenChange={setConfirmShrinkOpen}
        affected={shrinkAffected}
        pending={saving}
        onConfirm={handleConfirmShrinkDeletes}
      />

      {/* dirty 가드 — 변경 사항 폐기 확인 */}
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

// PATCH 본문 — initial과 다른 필드만 골라 보낸다.
// 변경 없는 필드는 보내지 않아 백엔드 EMPTY_PATCH_BODY 검증과도 호환.
function diffPatch(
  initial: ProjectFormValues,
  current: ProjectFormValues,
): {
  name?: string;
  startDate?: string;
  endDate?: string;
  coverImagePath?: string | null;
} {
  const out: {
    name?: string;
    startDate?: string;
    endDate?: string;
    coverImagePath?: string | null;
  } = {};
  if (initial.name !== current.name) out.name = current.name.trim();
  if (initial.startDate !== current.startDate) out.startDate = current.startDate;
  if (initial.endDate !== current.endDate) out.endDate = current.endDate;
  if (initial.coverImagePath !== current.coverImagePath) {
    out.coverImagePath = current.coverImagePath;
  }
  return out;
}
