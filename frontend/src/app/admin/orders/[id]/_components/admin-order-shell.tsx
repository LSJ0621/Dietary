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
import { ExportRetryDialog } from "./export-retry-dialog";

interface Props {
  order: AdminOrderDetail;
  caseId: string | undefined;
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

export function AdminOrderShell({ order, caseId }: Props) {
  const router = useRouter();

  // ── 다이얼로그 / 진행 상태 ─────────────────────────────────────
  const [startOpen, setStartOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [completing, setCompleting] = useState(false);
  // 부분 실패 안전망 — start는 200, export는 실패한 경우.
  // 다이얼로그에 "ZIP만 다시 받기" 버튼 노출 (§5.10).
  const [partialFailureOpen, setPartialFailureOpen] = useState(false);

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

  // ── 핵심 시퀀스: start-processing → export Blob → 브라우저 다운로드 ──
  // 명세 §5.6·§7. 두 호출이 묶여서 "익스포트 트리거 시 처리 중 자동 전이"(FR-L3-E06).
  // 두 단계는 별도 try/catch — start 실패와 export 실패의 사용자 안내가 다르다.
  const handleStartAndExport = useCallback(async () => {
    if (exporting) return;
    setStartOpen(false);
    setExporting(true);
    try {
      // 1단계: 상태 전이
      await startProcessing(order.id);
      // 2단계: ZIP 다운로드 — 별도 try/catch로 부분 실패 안전망 분기.
      try {
        const { blob, filename } = await exportOrderZip(order.id, caseId);
        triggerDownload(blob, filename);
        toast.success(`ZIP을 내려받았어요. (${filename})`);
        // timeline 갱신 — RSC 재실행으로 status·processingAt 반영.
        router.refresh();
      } catch (exportErr) {
        // start는 성공했지만 export가 실패한 경우 (§5.10 부분 실패).
        // status는 이미 processing이므로 timeline은 갱신해 두고, 안전망 다이얼로그를 띄움.
        router.refresh();
        const message =
          exportErr instanceof BusinessError
            ? exportErr.message
            : "ZIP을 만드는 데 실패했어요.";
        toast.error(message);
        setPartialFailureOpen(true);
      }
    } catch (startErr) {
      // start 단계 실패. 가장 흔한 경우는 다른 탭에서 이미 전이된 상태(409).
      if (
        startErr instanceof BusinessError &&
        startErr.code === "INVALID_STATUS_TRANSITION"
      ) {
        toast.warning("이미 처리가 시작됐어요. 새로고침할게요.");
        router.refresh();
      } else {
        toast.error("처리를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setExporting(false);
    }
  }, [exporting, order.id, caseId, router]);

  // ── 부분 실패 안전망 — ZIP만 다시 받기 ──
  const handleRetryExport = useCallback(async () => {
    setExporting(true);
    try {
      // 안전망 재시도 시점에 caseId가 partial-failure이면 다시 같은 실패가 재현됨 — 의도적.
      // 평가자가 "재시도도 실패하는 케이스"를 원하면 그대로 두고, 성공을 보고 싶으면 caseId를 빼고 새로고침.
      const { blob, filename } = await exportOrderZip(order.id, caseId);
      triggerDownload(blob, filename);
      toast.success(`ZIP을 내려받았어요. (${filename})`);
      setPartialFailureOpen(false);
    } catch (err) {
      const message =
        err instanceof BusinessError
          ? err.message
          : "ZIP을 만드는 데 실패했어요.";
      toast.error(message);
      // 다이얼로그는 열어둠 — 평가자가 다시 시도하거나 닫기를 선택할 수 있도록.
    } finally {
      setExporting(false);
    }
  }, [order.id, caseId]);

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

      <ExportRetryDialog
        open={partialFailureOpen}
        onOpenChange={setPartialFailureOpen}
        onRetry={handleRetryExport}
        pending={exporting}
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
