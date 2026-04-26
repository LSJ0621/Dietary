"use client";

import { useMemo } from "react";
import { DayPicker } from "react-day-picker";
import { ko } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { ChevronLeft, ChevronRight } from "lucide-react";

// 02-project §5.2 — 달력 패널.
// react-day-picker v9 래퍼. modifier로 (1) 기록 보유, (2) 기간 밖, (3) 오늘, (4) 선택 처리.
// 셀 자체는 라이브러리가 그리고, 마커·기간밖 회색만 우리가 칠한다.

interface Props {
  // 활성 프로젝트 기간 — 이 범위 밖의 셀은 disabled + 회색 + 툴팁
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  // 현재 표시 월 ("YYYY-MM") — 외부에서 통제 (URL/상위 상태와 동기화)
  month: string;
  // 선택된 날짜 ("YYYY-MM-DD") — null이면 미선택
  selectedDate: string | null;
  // 마커가 찍힐 날짜들 ("YYYY-MM-DD")
  daysWithRecords: string[];
  // 오늘 날짜 — 부모(ProjectShell)가 mount 후 클라이언트에서 결정해 내려보낸다.
  // SSR 시점엔 undefined → react-day-picker가 today 클래스를 안 씌움 → hydration mismatch 회피.
  // 첫 mount 직후 prop이 채워지며 today 셀에 표시가 들어온다 (한 셀 깜빡임 정도).
  today?: Date;
  // 콜백
  onMonthChange: (month: string) => void;
  onSelectDate: (date: string) => void;
}

// "YYYY-MM-DD" → Date (KST 기준 자정)
function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

// "YYYY-MM" → 그 달 1일 Date
function monthStringToDate(month: string): Date {
  return new Date(`${month}-01T00:00:00`);
}

// Date → "YYYY-MM"
function dateToMonthString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

// Date → "YYYY-MM-DD" (로컬 기준)
function dateToIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ProjectCalendar({
  startDate,
  endDate,
  month,
  selectedDate,
  daysWithRecords,
  today,
  onMonthChange,
  onSelectDate,
}: Props) {
  const startDateObj = useMemo(() => isoToDate(startDate), [startDate]);
  const endDateObj = useMemo(() => isoToDate(endDate), [endDate]);
  const monthDate = useMemo(() => monthStringToDate(month), [month]);
  const selectedDateObj = useMemo(
    () => (selectedDate ? isoToDate(selectedDate) : undefined),
    [selectedDate],
  );
  const recordDates = useMemo(
    () => daysWithRecords.map(isoToDate),
    [daysWithRecords],
  );

  // 기간 밖 = before startDate OR after endDate. before/after는 react-day-picker matcher.
  const outOfRangeMatchers = useMemo(
    () => [{ before: startDateObj }, { after: endDateObj }],
    [startDateObj, endDateObj],
  );

  // 기간 밖 셀 hover 시 툴팁을 띄우기 위해, 셀 클릭은 라이브러리가 disabled로 막아주고
  // 툴팁 자체는 day 셀 위에 div를 덮어 처리한다 — Footer에 두면 셀 단위 hover가 안 됨.
  // 단순화: react-day-picker가 disabled 셀에 .rdp-day_disabled 클래스를 붙임 →
  // 그 위에 invisible Tooltip wrapper로 hover만 잡는 방식 대신,
  // 사용자가 hover한 날짜를 modifier로 분리해 별도 처리.

  return (
    <div className="diet-project-calendar">
      <DayPicker
        mode="single"
        locale={ko}
        // 외부 통제 — month/onMonthChange 페어
        month={monthDate}
        onMonthChange={(d) => onMonthChange(dateToMonthString(d))}
        selected={selectedDateObj}
        onSelect={(d) => {
          // 미선택→선택, 선택→재선택 모두 d가 있을 때만 콜백
          if (d) onSelectDate(dateToIso(d));
        }}
        // today를 명시 prop으로 — SSR(컨테이너 UTC) vs CSR(브라우저 KST) 간 mismatch 회피.
        // 라이브러리는 today prop이 undefined면 내부적으로 new Date()를 매 렌더 호출하므로
        // SSR과 CSR이 다른 날을 today로 그릴 수 있다. 부모가 mount 전엔 의도적으로 화면 밖
        // 날짜(1900-01-01)를 내려보내 라이브러리의 default를 차단 → SSR/CSR 모두 today 비표시 →
        // mount 직후 진짜 오늘로 교체. (한 셀 깜빡임 정도, 의도적 트레이드오프)
        today={today ?? new Date("1900-01-01")}
        disabled={outOfRangeMatchers}
        // 마커 modifier — 셀에 점 표시
        modifiers={{ recorded: recordDates }}
        modifiersClassNames={{
          recorded: "diet-day-recorded",
          today: "diet-day-today",
          selected: "diet-day-selected",
          disabled: "diet-day-out-of-range",
        }}
        // 컴포넌트 오버라이드 — 화살표(lucide) + Day 셀(ARIA 보강)
        components={{
          Chevron: (props) =>
            props.orientation === "left" ? (
              <ChevronLeft size={16} strokeWidth={1.7} />
            ) : (
              <ChevronRight size={16} strokeWidth={1.7} />
            ),
          // react-day-picker는 기본으로 selected에 aria-selected만 부여한다.
          // 오늘 셀에 aria-current="date" 추가 — SR이 "오늘"을 안내할 수 있게.
          // (selected는 라이브러리 기본값을 그대로 사용)
          // day는 td 속성이 아니므로 분리해 버리고, modifiers는 today 판정에만 사용.
          Day: (props) => {
            const { modifiers } = props;
            // td 셀 속성만 추려 spread (day·modifiers 제거)
            const tdProps: React.HTMLAttributes<HTMLTableCellElement> = {
              ...props,
            };
            delete (tdProps as { day?: unknown }).day;
            delete (tdProps as { modifiers?: unknown }).modifiers;
            return (
              <td
                {...tdProps}
                aria-current={modifiers.today ? "date" : undefined}
              />
            );
          },
        }}
        // 키보드 — react-day-picker가 ←/→/↑/↓/PageUp/Down 기본 처리
        showOutsideDays
      />
      <p className="diet-project-calendar-hint">
        회색 날짜는 책 기간 밖이라 펼칠 수 없어요.
      </p>
    </div>
  );
}
