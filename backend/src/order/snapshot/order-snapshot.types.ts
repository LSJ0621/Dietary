/**
 * Order.snapshot JSON 구조 — docs/erd/04-order.md §3 + docs/spec/manifest-schema.md.
 *
 * Prisma 의 snapshot 컬럼은 불투명 Json 타입이라 DB 가 검증해주지 않는다.
 * 서비스 계층에서 박제·조회할 때 본 인터페이스로 캐스팅하여 타입 안전성을 확보한다.
 *
 * 핵심 규칙(docs SoT):
 *  - meals 는 4슬롯 고정 키 객체(배열 X). 비어있는 슬롯은 null.
 *  - 이미지 경로 필드는 `*SourcePath` (서버 원본). manifest 의 `*Path` 와 분리(§3.2).
 *  - 상태 정보(status·*At) 는 snapshot 에 절대 포함하지 않는다(§3.1).
 *  - orderMetadata.createdAt 만 예외적으로 허용(§3.1 화이트리스트).
 */

/** YYYY-MM-DD 형식 문자열 */
export type DateString = string;
/** ISO 8601 UTC 형식 문자열 */
export type IsoDateTime = string;

/** 끼니 슬롯별 스냅샷 페이로드 — manifest 와 1:1 키 매핑 */
export interface SnapshotMeal {
  /** 서버 원본 이미지 경로 (없으면 null). manifest 변환 시 photoPath 로 치환 */
  photoSourcePath: string | null;
  /** Meal.foodName → description 키명 치환 */
  description: string | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
}

/** 4슬롯 고정 키 — 비어있는 슬롯은 null */
export interface SnapshotMealsBySlot {
  breakfast: SnapshotMeal | null;
  lunch: SnapshotMeal | null;
  dinner: SnapshotMeal | null;
  snack: SnapshotMeal | null;
}

export interface SnapshotDailyPage {
  date: DateString;
  weight: number | null;
  reflection: string | null;
  meals: SnapshotMealsBySlot;
}

export interface SnapshotOrderMetadata {
  /** 주문 생성 시각 — 화이트리스트 예외(상태 전이 타임스탬프 아님) */
  createdAt: IsoDateTime;
  projectId: string;
  projectName: string;
  projectPeriod: { startDate: DateString; endDate: DateString };
  orderRange: { startDate: DateString; endDate: DateString };
}

export interface SnapshotCover {
  title: string;
  /** "YYYY.MM.DD ~ YYYY.MM.DD" 포맷 */
  period: string;
  /** Project.coverImagePath 그대로(서버 원본). 없으면 null */
  coverSourcePath: string | null;
  /** 구간 첫 weight (없으면 null) */
  startWeight: number | null;
  /** 구간 마지막 weight (없으면 null) */
  endWeight: number | null;
}

export interface SnapshotSummary {
  totalRecordedDays: number;
  /**
   * 끼니 0건이면 null (산출 불가). docs/screens/08-orders-user.md §5.7 — 거짓 0 fallback 차단.
   * 박제 시점에 결정되며 ADR-0005에 따라 이후 수정 X.
   */
  averageCalories: number | null;
  /**
   * 끼니 0건이면 객체 전체를 null. 일부만 누락된 부분 결측은 average() 가 0 으로 수렴(기존 정책 유지).
   */
  averageMacros: { carbs: number; protein: number; fat: number } | null;
  /** endWeight - startWeight. 체중 기록 0건이면 null (산출 불가) */
  weightChange: number | null;
  weightSeries: Array<{ date: DateString; weight: number }>;
}

export interface OrderSnapshot {
  orderMetadata: SnapshotOrderMetadata;
  bookStructure: { sections: ['cover', 'dailyPages', 'summary'] };
  cover: SnapshotCover;
  dailyPages: SnapshotDailyPage[];
  summary: SnapshotSummary;
}
