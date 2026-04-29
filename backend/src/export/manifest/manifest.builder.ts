import * as path from 'path';
import {
  OrderSnapshot,
  SnapshotMeal,
  SnapshotMealsBySlot,
} from '../../order/snapshot/order-snapshot.types';
import {
  Manifest,
  ManifestDailyPage,
  ManifestMeal,
  ManifestMealsBySlot,
} from './manifest.types';

/**
 * snapshot → manifest 변환 (순수 함수).
 *
 * 책임:
 *  - 이미지 경로 두 종류만 키·값 치환:
 *      cover.coverSourcePath              → cover.coverImagePath: "images/cover.{ext}"
 *      dailyPages[].meals.{slot}.photoSourcePath → photoPath: "images/{date}-{slot}.{ext}"
 *  - 나머지 필드(orderMetadata·bookStructure·summary·dailyPages 의 weight/reflection 등) 는 패스스루
 *  - orderId 는 manifest 최상위에 별도 주입(snapshot 에는 없음 — spec §3)
 *
 * 비책임:
 *  - DB 조회·파일 시스템 접근·archiver 사용 (export.service 에서 처리)
 *
 * 핵심 docs:
 *  - docs/spec/manifest-schema.md §2 (전체 스키마), §4 (파일명 규칙), §5 (변환 규약)
 *  - docs/erd/04-order.md §3.2 (이미지 경로 이중 표현)
 */
export function buildManifest(
  orderId: string,
  quantity: number,
  snapshot: OrderSnapshot,
): Manifest {
  return {
    orderId,
    // 본체 컬럼 — snapshot 외부에서 주입(ADR-0005 불변 정책 유지)
    quantity,
    // orderMetadata 는 snapshot 그대로 — 키·값 동일 (spec §5 패스스루)
    orderMetadata: snapshot.orderMetadata,
    bookStructure: snapshot.bookStructure,
    cover: {
      title: snapshot.cover.title,
      period: snapshot.cover.period,
      coverImagePath: snapshot.cover.coverSourcePath
        ? `images/cover${getExtension(snapshot.cover.coverSourcePath)}`
        : null,
      startWeight: snapshot.cover.startWeight,
      endWeight: snapshot.cover.endWeight,
    },
    dailyPages: snapshot.dailyPages.map(toManifestDailyPage),
    // summary 는 키·값 모두 동일 (재계산 X — ADR-0005)
    summary: snapshot.summary,
  };
}

// ─────────────────────────── 내부 헬퍼 ───────────────────────────

const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
type Slot = (typeof SLOTS)[number];

function toManifestDailyPage(page: OrderSnapshot['dailyPages'][number]): ManifestDailyPage {
  return {
    date: page.date,
    weight: page.weight,
    reflection: page.reflection,
    meals: toManifestMeals(page.date, page.meals),
  };
}

function toManifestMeals(
  date: string,
  meals: SnapshotMealsBySlot,
): ManifestMealsBySlot {
  return {
    breakfast: toManifestMeal(date, 'breakfast', meals.breakfast),
    lunch: toManifestMeal(date, 'lunch', meals.lunch),
    dinner: toManifestMeal(date, 'dinner', meals.dinner),
    snack: toManifestMeal(date, 'snack', meals.snack),
  };
}

function toManifestMeal(
  date: string,
  slot: Slot,
  meal: SnapshotMeal | null,
): ManifestMeal | null {
  // 슬롯 자체가 비어있으면 null 그대로 (4슬롯 고정 키 일관 — spec §3 디버깅 체크리스트)
  if (meal === null) return null;
  return {
    photoPath: meal.photoSourcePath
      ? `images/${date}-${slot}${getExtension(meal.photoSourcePath)}`
      : null,
    description: meal.description,
    carbs: meal.carbs,
    protein: meal.protein,
    fat: meal.fat,
    calories: meal.calories,
  };
}

/**
 * 원본 파일 경로에서 확장자만 추출 (".jpg", ".png", ".webp").
 * 확장자 없으면 ".jpg" 폴백 — spec §4 기본 표기.
 */
function getExtension(sourcePath: string): string {
  const ext = path.extname(sourcePath).toLowerCase();
  return ext || '.jpg';
}
