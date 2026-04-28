/**
 * 대시보드 응답 DTO — docs/api/03-dashboard.md §1 기준.
 *
 * state 값(active/completed/empty)에 따라 동반 필드가 달라지는 union.
 * 클라이언트는 `state` 분기로 컴포넌트를 선택한다.
 *
 * 응답 직렬화:
 *  - 날짜는 'YYYY-MM-DD' 문자열 (api/README §3.1)
 *  - 숫자는 소수점 두 자리 (체중·체중 변화·진행률)
 *  - 값이 없으면 null (필드 자체를 빼지 않음 — api/README §3.1)
 */

/** 활성 프로젝트 존재 — PRD 케이스 A */
export interface DashboardActiveResponseDto {
  state: 'active';
  project: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    /**
     * 표지 이미지 경로(POSIX). 미설정이면 null.
     * docs/screens/01-home.md §11 BE-H2 — `/projects/active` 별도 호출을 dashboard 응답으로 흡수.
     */
    coverImagePath: string | null;
  };
  metrics: {
    /** 가장 최근 체중 기록. 체중 기록이 한 번도 없으면 null */
    currentWeight: number | null;
    /** 시작 시점에 가장 가까운 체중 기록. 체중 기록이 없으면 null */
    startWeight: number | null;
    /** currentWeight - startWeight. 둘 중 하나라도 null 이면 null */
    weightChange: number | null;
    /** 마지막 기록일부터 거꾸로 세어 연속된 일수 (FR-L1-DB03) */
    streak: number;
    /** 프로젝트 총 일수 (endDate - startDate + 1) */
    totalDays: number;
    /** 기록이 있는 날짜 수 (DailyEntry deletedAt IS NULL) */
    recordedDays: number;
    /** (recordedDays / totalDays) * 100, 소수점 2자리 */
    progressPercentage: number;
    /** 체중이 기록된 날짜만 포함, 날짜순 오름차순 (FR-L1-DB02) */
    chart: Array<{ date: string; weight: number }>;
    /**
     * 오늘(KST 기준 UTC 자정 Date) DailyEntry 존재 여부.
     * docs/screens/01-home.md §11 BE-H1 — `/entries/{today}` 별도 호출을 dashboard 응답으로 흡수.
     * 활성 프로젝트 기간 밖이면 항상 false.
     */
    recordedToday: boolean;
  };
  /**
   * 본 활성 프로젝트의 처리 미완(pending|processing) 주문 존재 여부.
   * docs/screens/01-home.md §11 BE-H4 — `/orders?status=pending|processing` 2회 호출을 dashboard 응답으로 흡수.
   */
  hasUnprocessedOrder: boolean;
}

/** 활성 X + 가장 최근 종료 프로젝트 O — PRD 케이스 B */
export interface DashboardCompletedResponseDto {
  state: 'completed';
  project: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    /**
     * 표지 이미지 경로(POSIX). 미설정이면 null.
     * docs/screens/01-home.md §5.B / §6 — case B 자동 주문 제안 카드(FR-L2-O02)에서
     * "지난 [책 제목]" 옆 표지 썸네일 노출용. active 응답의 coverImagePath와 동일 출처.
     */
    coverImagePath: string | null;
    /** 기록이 있는 날짜 수 */
    totalRecordedDays: number;
    /** 시작 ~ 마지막 체중 변화량. 산출 불가 시 null */
    weightChange: number | null;
  };
  /**
   * 본 케이스 진입 조건상 항상 false (docs §1.2).
   * 향후 상태 안내 분기에 대비해 명시적으로 노출.
   */
  hasUnprocessedOrder: boolean;
}

/** 프로젝트 자체가 없음 — PRD 케이스 C */
export interface DashboardEmptyResponseDto {
  state: 'empty';
}

export type DashboardResponseDto =
  | DashboardActiveResponseDto
  | DashboardCompletedResponseDto
  | DashboardEmptyResponseDto;
