"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { XIcon } from "lucide-react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import type {
  CalendarResponse,
  DailyEntry,
  EntryListItem,
  EntryListResponse,
  Project,
} from "@/lib/types/project";
import {
  getCalendar,
  getEntry,
  listEntries,
} from "@/lib/api/project";
import { ProjectCalendar } from "@/components/project/project-calendar";
import { EntryDetailPanel } from "./entry-detail-panel";
import { MonthlyEntriesList } from "./monthly-entries-list";

// 02-project Shell — 좌(달력) + 우(상세) + 하(리스트)의 상태 통합.
// URL `?date=`와 동기화. 월 변경 시 캘린더·리스트 동시 갱신.
// 좁은 폭(≤1023): 셀/카드 클릭 시 상세를 Sheet로 띄움 (§4·§8).
//   - 768~1023: 모달 시트 (가운데, max-height 기준)
//   - <768: 풀스크린 시트 (max-height 92svh)
// 두 케이스 모두 side="bottom" + 높이만 분기 (단일 컴포넌트, CSS로 처리).

interface Props {
  project: Project;
  initialDate: string; // YYYY-MM-DD
}

export function ProjectShell({ project, initialDate }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // 03-history `/history/{id}`에서도 본 셸을 재사용하므로 현재 경로를 동적으로 사용해야 한다.
  // 하드코딩된 "/project"로 replace하면 /history/{id} 진입 직후 /project로 튕겨나간다(회귀).
  const pathname = usePathname();

  // ── 상태 ─────────────────────────────────────────────────────
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [month, setMonth] = useState<string>(initialDate.slice(0, 7));
  const [entry, setEntry] = useState<DailyEntry | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [calendar, setCalendar] = useState<CalendarResponse>({
    month: initialDate.slice(0, 7),
    daysWithRecords: [],
  });
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [allEntries, setAllEntries] = useState<EntryListItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // 좁은 폭(≤1023) — 모바일/태블릿 — 시트로 상세를 띄우고 메인 영역은 탭으로 토글
  const [isNarrow, setIsNarrow] = useState(false);
  // 오늘 — SSR/CSR 타임존 mismatch 회피용. mount 후에만 채워서 ProjectCalendar로 전달.
  // 컨테이너 UTC vs 브라우저 KST 차이로 today 셀이 SSR↔CSR 다르게 그려지는 hydration 경고를 차단.
  const [today, setToday] = useState<Date | undefined>(undefined);
  useEffect(() => {
    setToday(new Date());
  }, []);

  // ── 폭 분기 ────────────────────────────────────────────────
  // 1023 이하: 좁은 폭. 명세 §8 — 768~1023(태블릿)·<768(모바일) 모두 시트 토글 사용.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const apply = () => setIsNarrow(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // ── 데이터 로딩 ──────────────────────────────────────────────
  // 선택 날짜 변경 시 — 우측 패널 갱신.
  // useEffect 콜백을 async로 못 만드므로 IIFE로 감싸 try/catch 적용.
  // mock에선 안 터지지만 백엔드 붙으면 사일런트 실패가 사용자에게 안 보이는 게 더 위험.
  useEffect(() => {
    let aborted = false;
    setEntryLoading(true);
    setEntryError(null);
    (async () => {
      try {
        const e = await getEntry(project.id, selectedDate);
        if (!aborted) setEntry(e);
      } catch {
        if (!aborted) setEntryError("기록을 불러오지 못했어요. 다시 시도해 주세요.");
      } finally {
        if (!aborted) setEntryLoading(false);
      }
    })();
    return () => {
      aborted = true;
    };
  }, [project.id, selectedDate]);

  // 월 변경 시 — 달력 마커 갱신
  useEffect(() => {
    let aborted = false;
    setCalendarError(null);
    (async () => {
      try {
        const c = await getCalendar(project.id, month);
        if (!aborted) setCalendar(c);
      } catch {
        if (!aborted) setCalendarError("달력을 불러오지 못했어요. 다시 시도해 주세요.");
      }
    })();
    return () => {
      aborted = true;
    };
  }, [project.id, month]);

  // 진입 시 1회 — 카드 리스트 (현재는 limit=200. D6 결정 후 month 쿼리로 교체)
  useEffect(() => {
    let aborted = false;
    setListError(null);
    (async () => {
      try {
        const res: EntryListResponse = await listEntries(project.id, {
          limit: 200,
        });
        if (!aborted) setAllEntries(res.items);
      } catch {
        if (!aborted) setListError("리스트를 불러오지 못했어요. 다시 시도해 주세요.");
      }
    })();
    return () => {
      aborted = true;
    };
  }, [project.id]);

  // ── URL 동기화 — 선택 날짜만 ?date= 에 반영 ─────────────────
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (params.get("date") === selectedDate) return;
    params.set("date", selectedDate);
    // 현재 경로 그대로 유지(/project 또는 /history/{id}) — 03-history 재사용 호환.
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    // searchParams·pathname을 의존성에 두면 무한 루프 — selectedDate 단독 트리거로 충분
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  // ── 핸들러 ───────────────────────────────────────────────────
  const handleSelectDate = useCallback(
    (date: string) => {
      setSelectedDate(date);
      // 월이 다르면 달력도 함께 이동 (리스트 카드 클릭 시)
      const m = date.slice(0, 7);
      if (m !== month) setMonth(m);
      // 좁은 폭에선 상세를 sheet로 띄움
      if (isNarrow) setSheetOpen(true);
    },
    [month, isNarrow],
  );

  const handleMonthChange = useCallback((m: string) => {
    setMonth(m);
  }, []);

  const handleDeleted = useCallback(async () => {
    // 삭제 후 — 우측 패널·캘린더·리스트 재호출.
    // mock에서는 deleteEntry가 실제 데이터를 안 지우므로 시각 변화는 없지만,
    // 백엔드 붙으면 자동으로 sync 됨.
    setEntry(null);
    setCalendarError(null);
    setListError(null);
    try {
      const [c, l] = await Promise.all([
        getCalendar(project.id, month),
        listEntries(project.id, { limit: 200 }),
      ]);
      setCalendar(c);
      setAllEntries(l.items);
    } catch {
      setListError("삭제 후 새로고침에 실패했어요. 페이지를 다시 열어 주세요.");
    }
    setSheetOpen(false);
  }, [project.id, month]);

  // ── 파생값 ───────────────────────────────────────────────────
  // 현재 표시 월 기준으로 리스트 필터링 (D6 전까지 클라이언트 필터링)
  const monthlyItems = useMemo(
    () => allEntries.filter((e) => e.date.startsWith(`${month}-`)),
    [allEntries, month],
  );

  const isCurrentMonth = useMemo(
    () => new Date().toISOString().slice(0, 7) === month,
    [month],
  );

  // ── 부분 컴포넌트 ─────────────────────────────────────────────
  const calendarBlock = (
    <>
      <ProjectCalendar
        startDate={project.startDate}
        endDate={project.endDate}
        month={month}
        selectedDate={selectedDate}
        daysWithRecords={calendar.daysWithRecords}
        today={today}
        onMonthChange={handleMonthChange}
        onSelectDate={handleSelectDate}
      />
      {calendarError && (
        <p className="diet-project-error" role="status">
          {calendarError}
        </p>
      )}
    </>
  );

  const detailBlock = entryError ? (
    <p className="diet-project-error" role="status">
      {entryError}
    </p>
  ) : entryLoading ? (
    <p className="diet-entry-loading">불러오는 중...</p>
  ) : (
    <EntryDetailPanel
      project={project}
      entry={entry}
      selectedDate={selectedDate}
      onDeleted={handleDeleted}
    />
  );

  const listBlock = (
    <>
      {listError && (
        <p className="diet-project-error" role="status">
          {listError}
        </p>
      )}
      <MonthlyEntriesList
        month={month}
        items={monthlyItems}
        selectedDate={selectedDate}
        isCurrentMonth={isCurrentMonth}
        onSelectDate={handleSelectDate}
      />
    </>
  );

  // ── 렌더 ─────────────────────────────────────────────────────

  // 좁은 폭(≤1023): 상단 탭 (달력 | 리스트) → 셀/카드 클릭 시 Sheet
  if (isNarrow) {
    return (
      <div className="diet-project-shell is-narrow">
        <Tabs defaultValue="calendar" className="diet-project-tabs">
          <TabsList>
            <TabsTrigger value="calendar">달력</TabsTrigger>
            <TabsTrigger value="list">리스트</TabsTrigger>
          </TabsList>
          <TabsContent value="calendar">{calendarBlock}</TabsContent>
          <TabsContent value="list">{listBlock}</TabsContent>
        </Tabs>

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            className="diet-project-sheet"
            showCloseButton={false}
          >
            <SheetTitle className="sr-only">선택 날짜 기록</SheetTitle>
            {/* 한국어 닫기 버튼 — 기본 sr-only "Close"를 한국어로 교체 */}
            <SheetClose
              className="diet-sheet-close"
              aria-label="닫기"
            >
              <XIcon size={16} strokeWidth={1.7} />
              <span className="sr-only">닫기</span>
            </SheetClose>
            {detailBlock}
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  // 데스크탑(≥1024): 좌(달력) + 우(상세) 2열 + 하단 리스트
  return (
    <div className="diet-project-shell">
      <div className="diet-project-grid">
        <div className="diet-project-left">{calendarBlock}</div>
        <div className="diet-project-right">{detailBlock}</div>
      </div>

      {listBlock}
    </div>
  );
}
