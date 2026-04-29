/**
 * manifest.json 타입 — docs/spec/manifest-schema.md §2 와 글자 단위 일치.
 *
 * snapshot(서버 원본) 과 manifest(파트너 전달) 의 차이는 spec §5 "이미지 경로 변환 규약":
 *  - snapshot.cover.coverSourcePath  → manifest.cover.coverImagePath  (값·키 모두 변환)
 *  - snapshot.dailyPages[].meals.{slot}.photoSourcePath → manifest 의 photoPath
 *  - 그 외 필드(orderMetadata·bookStructure·summary 등) 는 모두 패스스루.
 *
 * "상태 정보(status·*At) 절대 포함 X" 는 snapshot 에서 이미 빠져 있으므로
 * 빌더가 패스스루하면 자동 충족 (ADR-0005·ERD §3.1).
 */

import {
  DateString,
  IsoDateTime,
  SnapshotOrderMetadata,
} from '../../order/snapshot/order-snapshot.types';

/** ZIP 내부 상대경로 (예: "images/cover.jpg" 또는 "images/2026-02-01-breakfast.jpg") */
export type ZipImagePath = string;

export interface ManifestMeal {
  /** 끼니 이미지의 ZIP 상대경로. snapshot 에 photoSourcePath 가 null 이면 여기도 null */
  photoPath: ZipImagePath | null;
  description: string | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
}

/** 4슬롯 고정 키 — 비어있는 슬롯은 null (snapshot 과 동일 구조) */
export interface ManifestMealsBySlot {
  breakfast: ManifestMeal | null;
  lunch: ManifestMeal | null;
  dinner: ManifestMeal | null;
  snack: ManifestMeal | null;
}

export interface ManifestDailyPage {
  date: DateString;
  weight: number | null;
  reflection: string | null;
  meals: ManifestMealsBySlot;
}

/** orderMetadata 는 snapshot 과 동일 키 — 패스스루 */
export type ManifestOrderMetadata = SnapshotOrderMetadata;

export interface ManifestCover {
  title: string;
  /** "YYYY.MM.DD ~ YYYY.MM.DD" 포맷 */
  period: string;
  /** 커버 이미지의 ZIP 상대경로. snapshot.cover.coverSourcePath 가 null 이면 여기도 null */
  coverImagePath: ZipImagePath | null;
  startWeight: number | null;
  endWeight: number | null;
}

/**
 * snapshot.summary 패스스루 — nullable 정책은 SnapshotSummary 단일 진실(snapshot 박제 시점 결정).
 * 끼니 0건이면 averageCalories·averageMacros 가 null, 체중 0건이면 weightChange 가 null.
 * docs/spec/manifest-schema.md §3 — `summary.weightChange` null 허용 명시.
 */
export interface ManifestSummary {
  totalRecordedDays: number;
  averageCalories: number | null;
  averageMacros: { carbs: number; protein: number; fat: number } | null;
  weightChange: number | null;
  weightSeries: Array<{ date: DateString; weight: number }>;
}

export interface Manifest {
  /** 파트너 역추적용. snapshot 에는 없고 익스포트 시 주입(spec §3) */
  orderId: string;
  /**
   * 책 제작 권수. Order 본체 컬럼이며 snapshot 에는 박제하지 않음(ADR-0005 보존).
   * 1 이상 정수. 파트너는 이 값으로 동일 콘텐츠를 N 권 제작.
   */
  quantity: number;
  orderMetadata: ManifestOrderMetadata;
  bookStructure: { sections: ['cover', 'dailyPages', 'summary'] };
  cover: ManifestCover;
  dailyPages: ManifestDailyPage[];
  summary: ManifestSummary;
}

/** 명시적으로 ISO 8601 UTC 문자열임을 강조 (orderMetadata.createdAt 화이트리스트 대응) */
export type ManifestCreatedAt = IsoDateTime;
