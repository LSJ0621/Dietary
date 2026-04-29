"use client";

// 09-admin §5 — 상세 화면 통합 셸.
// 책임:
//   ① 메타·표지 + 진행 timeline + 액션 바 + 요약 + dailyPages 펼침을 한 트리에 조립
//   ② "ZIP 내보내기 & 처리 시작" 시퀀스(start-processing → export Blob → 브라우저 다운로드)
//   ③ "완료 처리" 동작
//   ④ 부분 실패 안전망(start 200 + export 실패) 다이얼로그 노출
//   ⑤ dailyPages 사진 클릭 시 라이트박스 (04-book Lightbox 재사용)
//
// useState/useReducer 외 상태 관리는 도입 X (frontend.md §4.3) — 본 화면도 단순.

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { AdminOrderDetail } from "@/lib/types/admin";
import type { MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_ORDER } from "@/lib/types/project";
import { BusinessError } from "@/lib/api/client";
import {
  completeOrder,
  exportOrderZip,
  startProcessing,
} from "@/lib/api/admin";
import {
  Lightbox,
  type LightboxPhoto,
} from "@/app/book-preview/_components/lightbox";
import { AdminOrderMeta } from "./admin-order-meta";
import { AdminOrderTimeline } from "./admin-order-timeline";
import { AdminActionBar } from "./admin-action-bar";
import { AdminOrderSummary } from "./admin-order-summary";
import { AdminDailyPages } from "./admin-daily-pages";
import { StartProcessingDialog } from "./start-processing-dialog";
import { CompleteDialog } from "./complete-dialog";

interface Props {
  order: AdminOrderDetail;
}

// ZIP 다운로드 트리거 — Blob을 받아 a[download] click으로 브라우저 다운로드 다이얼로그 띄움.
// document/a 사용은 SSR에서 호출되지 않도록 본 컴포넌트가 'use client'임을 보장한 뒤 호출.
//
// revokeObjectURL과 a.remove()를 click 직후 동기로 호출하면 Safari/iOS·일부 Firefox에서
// 다운로드가 시작되기 전에 URL이 무효화되어 실패할 수 있다(브라우저별 알려진 회피책).
// 1000ms 지연으로 다운로드 시작이 충분히 보장되는 시점에 정리한다.
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  // 일부 브라우저는 detached element click을 무시 — 한 번 attach 후 click.
  document.body.appendChild(a);
  a.click();
  // a.remove()와 URL 해제는 다운로드 시작 후로 미룬다.
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

export function AdminOrderShell({ order }: Props) {
  const router = useRouter();

  // ── 다이얼로그 / 진행 상태 ─────────────────────────────────────
  const [startOpen, setStartOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [completing, setCompleting] = useState(false);

  // ── 라이트박스 풀 (snapshot.dailyPages 전체에서 사진만 모음) ──
  const lightboxPhotos = useMemo<LightboxPhoto[]>(() => {
    const list: LightboxPhoto[] = [];
    for (const page of order.snapshot.dailyPages) {
      for (const slot of MEAL_SLOT_ORDER) {
        const meal = page.meals[slot];
        if (meal && meal.imagePath) {
          list.push({
            date: page.date,
            slot,
            imagePath: meal.imagePath,
            foodName: meal.foodName,
          });
        }
      }
    }
    return list;
  }, [order.snapshot.dailyPages]);
  const [lightboxIndex, setLightboxIndex] = useState(-1);

  const handlePhotoClick = useCallback(
    (date: string, slot: MealSlot) => {
      const idx = lightboxPhotos.findIndex(
        (p) => p.date === date && p.slot === slot,
      );
      if (idx >= 0) setLightboxIndex(idx);
    },
    [lightboxPhotos],
  );

  // ── 핵심 시퀀스: export Blob → 브라우저 다운로드 → start-processing ──
  // 사용자 UX: ZIP 다운로드가 성공해야 비로소 처리 중으로 전이.
  // export 실패 시 status는 pending 유지 → 사용자는 그냥 다시 클릭하면 됨(파일 누락 등 진단 후).
  // 두 단계는 별도 try/catch — export 실패와 start 실패의 안내가 다르다.
  const handleStartAndExport = useCallback(async () => {
    if (exporting) return;
    setStartOpen(false);
    setExporting(true);
    try {
      // 1단계: ZIP 다운로드 — 실패하면 상태 그대로(pending) 유지하고 종료.
      const { blob, filename } = await exportOrderZip(order.id);
      triggerDownload(blob, filename);

      // 2단계: 상태 전이 — ZIP 성공 후에만 실행.
      try {
        await startProcessing(order.id);
        toast.success(`ZIP을 내려받았어요. (${filename})`);
      } catch (startErr) {
        // ZIP은 받았지만 상태 전이 실패 — 다른 탭에서 이미 전이된 경우(409) 등.
        if (
          startErr instanceof BusinessError &&
          startErr.code === "INVALID_STATUS_TRANSITION"
        ) {
          toast.warning(
            `ZIP을 내려받았어요. 다른 곳에서 이미 처리가 시작된 상태예요. (${filename})`,
          );
        } else {
          toast.warning(
            `ZIP은 내려받았지만 상태 전이에 실패했어요. 다시 시도해 주세요. (${filename})`,
          );
        }
      }
      // 어느 쪽이든 timeline 갱신 — RSC 재실행으로 최신 status·processingAt 반영.
      router.refresh();
    } catch (exportErr) {
      // export 단계 실패. 상태는 그대로 pending — 사용자가 다시 클릭할 수 있게 안내만.
      const message =
        exportErr instanceof BusinessError
          ? exportErr.message
          : "ZIP을 만드는 데 실패했어요.";
      toast.error(message);
    } finally {
      setExporting(false);
    }
  }, [exporting, order.id, router]);

  // ── ZIP만 다시 받기 (processing 상태 보조 액션) ──
  // 분실/실패 복구용 — 상태 전이는 일으키지 않는다.
  const handleReexport = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await exportOrderZip(order.id);
      triggerDownload(blob, filename);
      toast.success(`ZIP을 다시 내려받았어요. (${filename})`);
    } catch (err) {
      const message =
        err instanceof BusinessError
          ? err.message
          : "ZIP을 만드는 데 실패했어요.";
      toast.error(message);
    } finally {
      setExporting(false);
    }
  }, [exporting, order.id]);

  // ── 완료 처리 ──
  const handleComplete = useCallback(async () => {
    if (completing) return;
    setCompleteOpen(false);
    setCompleting(true);
    try {
      await completeOrder(order.id);
      toast.success("이 주문을 완료 처리했어요.");
      router.refresh();
    } catch (err) {
      if (
        err instanceof BusinessError &&
        err.code === "INVALID_STATUS_TRANSITION"
      ) {
        toast.warning("처리 중 상태에서만 완료할 수 있어요. 새로고침할게요.");
        router.refresh();
      } else {
        toast.error("완료 처리를 하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setCompleting(false);
    }
  }, [completing, order.id, router]);

  return (
    <section className="diet-admin-detail">
      <AdminOrderMeta order={order} />

      <div className="diet-admin-detail-grid">
        <div className="diet-admin-detail-col">
          <AdminOrderTimeline order={order} />
          <AdminActionBar
            status={order.status}
            exporting={exporting}
            completing={completing}
            onClickStart={() => setStartOpen(true)}
            onClickComplete={() => setCompleteOpen(true)}
            onClickReexport={handleReexport}
          />
        </div>
        <div className="diet-admin-detail-col">
          <AdminOrderSummary
            cover={order.snapshot.cover}
            summary={order.snapshot.summary}
          />
        </div>
      </div>

      <AdminDailyPages
        dailyPages={order.snapshot.dailyPages}
        onPhotoClick={handlePhotoClick}
      />

      <StartProcessingDialog
        open={startOpen}
        onOpenChange={setStartOpen}
        bookTitle={order.snapshot.cover.title}
        onConfirm={handleStartAndExport}
        pending={exporting}
      />

      <CompleteDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        bookTitle={order.snapshot.cover.title}
        onConfirm={handleComplete}
        pending={completing}
      />

      <Lightbox
        photos={lightboxPhotos}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(-1)}
        onIndexChange={setLightboxIndex}
      />
    </section>
  );
}
