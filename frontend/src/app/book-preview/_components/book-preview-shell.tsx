// 04-book-preview Shell — 컨트롤 바 + 표지 + 일일 펼침 + 마지막 페이지 + 라이트박스 + 다이얼로그.
// 상태(currentSpread/lightbox/dialog) 통합 + URL 동기화 + 미처리 주문 체크.
//
// 페이지 인덱스 모델: 표지(0) → 일일(1..N) → 마지막(N+1).
// "spread"는 데스크탑(≥1024px) 좌우 펼침 단위. 모바일은 1장 단위.

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { OrderPreview, ProjectOptions } from "@/lib/types/book-preview";
import type { Project, MealSlot } from "@/lib/types/project";
import { MEAL_SLOT_ORDER } from "@/lib/types/project";
import { ControlBar } from "./control-bar";
import { CoverPage } from "./cover-page";
import { DailyPage } from "./daily-page";
import { LastPage } from "./last-page";
import { PageNavigator } from "./page-navigator";
import {
  Lightbox,
  type LightboxPhoto,
} from "./lightbox";
import { OrderConfirmDialog } from "./order-confirm-dialog";
import { checkUnprocessedOrders } from "@/lib/api/book-preview";

interface Props {
  options: ProjectOptions;
  project: Project;
  preview: OrderPreview;
}

export function BookPreviewShell({ options, project, preview }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── 폭 분기 ────────────────────────────────────────────────────
  // 1024 이상: 좌우 펼침 2장. 그 이하: 1장.
  // V1 검증 결과(아래 §)에 따라 데스크탑도 1장 fallback이 필요해지면 isWide 분기 정리.
  const [isWide, setIsWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setIsWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // ── 페이지 인덱스 ──────────────────────────────────────────────
  // 0: 표지, 1..N: 일일 N장, N+1: 마지막 페이지
  const totalPages = preview.dailyPages.length + 2;
  const [pageIndex, setPageIndex] = useState(0);

  // 프로젝트/구간 변경 시 첫 페이지로 리셋
  useEffect(() => {
    setPageIndex(0);
  }, [preview.projectId, preview.rangeStart, preview.rangeEnd]);

  // 펼침 단위 — 데스크탑: 일일 페이지(1..N)는 2장씩 묶음. 표지·마지막은 1장.
  // 모바일: 1장 단위 그대로.
  const stepBack = useCallback(() => {
    setPageIndex((cur) => {
      if (cur === 0) return 0;
      if (!isWide) return cur - 1;
      // 일일 펼침에서 좌측 페이지(홀수 인덱스)는 2장 묶음의 시작 — 2장 단위로 뒤로
      if (cur >= 1 && cur <= preview.dailyPages.length) {
        const isSpreadStart = cur % 2 === 1;
        if (isSpreadStart) return Math.max(cur - 2, 0);
        return cur - 1;
      }
      // 마지막 페이지(N+1) → 일일 마지막 펼침으로
      return cur - 1;
    });
  }, [isWide, preview.dailyPages.length]);

  const stepForward = useCallback(() => {
    setPageIndex((cur) => {
      if (cur >= totalPages - 1) return totalPages - 1;
      if (!isWide) return cur + 1;
      // 일일 펼침에서 좌측 페이지(홀수 인덱스)는 2장 단위로 전진
      if (cur >= 1 && cur < preview.dailyPages.length) {
        const isSpreadStart = cur % 2 === 1;
        if (isSpreadStart) return Math.min(cur + 2, totalPages - 1);
        return cur + 1;
      }
      return cur + 1;
    });
  }, [isWide, preview.dailyPages.length, totalPages]);

  // 키보드 ←/→ 페이지 이동 (라이트박스·다이얼로그가 열려 있으면 그쪽 우선)
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (lightboxIndex >= 0 || confirmOpen) return;
      // input/textarea 포커스 중에는 무시
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") stepBack();
      if (e.key === "ArrowRight") stepForward();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [stepBack, stepForward, lightboxIndex, confirmOpen]);

  // 모바일 스와이프 — book stage 영역에서만
  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || isWide) return;
    const onStart = (e: TouchEvent) => {
      touchStartX.current = e.touches[0].clientX;
    };
    const onEnd = (e: TouchEvent) => {
      if (touchStartX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      if (Math.abs(dx) > 60) {
        if (dx > 0) stepBack();
        else stepForward();
      }
      touchStartX.current = null;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onEnd);
    };
  }, [isWide, stepBack, stepForward]);

  // ── 미처리 주문 체크 (1회) ─────────────────────────────────────
  const [hasUnprocessedOrder, setHasUnprocessedOrder] = useState(false);
  useEffect(() => {
    let aborted = false;
    (async () => {
      try {
        const res = await checkUnprocessedOrders(preview.projectId);
        if (!aborted) setHasUnprocessedOrder(res);
      } catch {
        // 미처리 체크는 보조 정보 — 실패 시 false로 두고 사용자는 정상 주문 흐름 진입.
        // 백엔드가 막으면 §10 UNFINISHED_ORDER_EXISTS 토스트로 회복.
      }
    })();
    return () => {
      aborted = true;
    };
  }, [preview.projectId]);

  // ── URL 동기화 ─────────────────────────────────────────────────
  const handleProjectChange = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("projectId", id);
      // 프로젝트가 바뀌면 구간은 리셋 (전체 기간 디폴트로 흘러가도록 삭제)
      params.delete("rangeStart");
      params.delete("rangeEnd");
      router.push(`/book-preview?${params.toString()}`);
    },
    [router, searchParams],
  );

  const handleRangeApply = useCallback(
    (start: string, end: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("projectId", preview.projectId);
      params.set("rangeStart", start);
      params.set("rangeEnd", end);
      router.push(`/book-preview?${params.toString()}`);
    },
    [router, searchParams, preview.projectId],
  );

  // ── 라이트박스 풀 (페이지 경계 넘어 사진 순회) ────────────────
  const allPhotos = useMemo<LightboxPhoto[]>(() => {
    const list: LightboxPhoto[] = [];
    for (const page of preview.dailyPages) {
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
  }, [preview.dailyPages]);

  const handlePhotoClick = useCallback(
    (date: string, slot: MealSlot) => {
      const idx = allPhotos.findIndex(
        (p) => p.date === date && p.slot === slot,
      );
      if (idx >= 0) setLightboxIndex(idx);
    },
    [allPhotos],
  );

  // ── 렌더 — 현재 페이지에 따라 표지/일일/마지막 분기 ────────────
  const renderCurrent = () => {
    // 표지
    if (pageIndex === 0) {
      return (
        <div className="diet-book-stage is-cover">
          <CoverPage preview={preview} />
        </div>
      );
    }
    // 마지막 페이지
    if (pageIndex === totalPages - 1) {
      return (
        <div className="diet-book-stage is-last">
          <LastPage
            bookTitle={preview.cover.title}
            hasUnprocessedOrder={hasUnprocessedOrder}
            onOrderClick={() => setConfirmOpen(true)}
          />
        </div>
      );
    }
    // 일일 페이지 — 1..N
    const dailyIdx = pageIndex - 1; // 0-base
    const left = preview.dailyPages[dailyIdx];
    const right =
      isWide && dailyIdx + 1 < preview.dailyPages.length
        ? preview.dailyPages[dailyIdx + 1]
        : null;

    // "전날" = 현재 페이지보다 앞쪽에서 weight가 채워진 가장 최근 페이지.
    // 체중을 띄엄띄엄 기록한 사용자도 의미 있는 비교가 되도록 단순 idx-1이 아니라 최근값을 찾음.
    const findPrevWeight = (idx: number): number | null => {
      for (let i = idx - 1; i >= 0; i--) {
        const w = preview.dailyPages[i].weight;
        if (w !== null) return w;
      }
      return null;
    };
    const leftPrev = findPrevWeight(dailyIdx);
    const rightPrev = right ? findPrevWeight(dailyIdx + 1) : null;

    return (
      <div className={isWide ? "diet-book-stage is-spread" : "diet-book-stage"}>
        <DailyPage
          page={left}
          pageNumber={dailyIdx + 1}
          bookTitle={preview.cover.title}
          previousWeight={leftPrev}
          onPhotoClick={(slot) => handlePhotoClick(left.date, slot)}
        />
        {right && (
          <DailyPage
            page={right}
            pageNumber={dailyIdx + 2}
            bookTitle={preview.cover.title}
            previousWeight={rightPrev}
            onPhotoClick={(slot) => handlePhotoClick(right.date, slot)}
          />
        )}
      </div>
    );
  };

  // 인디케이터 표시 — "현재 / 전체"는 페이지 단위(1..totalPages)로
  const indicatorCurrent = pageIndex + 1;

  return (
    <div className="diet-book-preview-shell">
      <ControlBar
        // 프로젝트·구간이 바뀌면 ControlBar를 새로 마운트해 draft 상태를 prop으로 초기화.
        // 본 컴포넌트 내부 prop→state sync 안티패턴(setState during render) 대신 React 19 권장 key reset.
        key={`${preview.projectId}-${preview.rangeStart}-${preview.rangeEnd}`}
        options={options}
        selectedProjectId={preview.projectId}
        rangeStart={preview.rangeStart}
        rangeEnd={preview.rangeEnd}
        projectStart={project.startDate}
        projectEnd={project.endDate}
        onProjectChange={handleProjectChange}
        onRangeApply={handleRangeApply}
      />

      <div
        className="diet-book-stage-wrap"
        ref={stageRef}
        aria-live="polite"
        // key로 트랜지션 트리거 (cross-fade는 CSS animation에 위임)
        key={pageIndex}
      >
        {renderCurrent()}
      </div>

      <PageNavigator
        current={indicatorCurrent}
        total={totalPages}
        canPrev={pageIndex > 0}
        canNext={pageIndex < totalPages - 1}
        onPrev={stepBack}
        onNext={stepForward}
      />

      <Lightbox
        photos={allPhotos}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(-1)}
        onIndexChange={setLightboxIndex}
      />

      <OrderConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        preview={preview}
      />
    </div>
  );
}
