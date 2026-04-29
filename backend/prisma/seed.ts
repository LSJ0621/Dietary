/**
 * SweetBook 시드 — frontend mock 9 화면을 백엔드 DB에 박제.
 *
 * 단일 진실:
 *  - 활성 프로젝트 1건 + 종료 프로젝트 다수 + entries(체중·회고·끼니 4슬롯 + 사진 path)
 *  - 주문 8건 (status 4종 모두 분포) — snapshot은 OrderService와 동일 buildSnapshot 사용
 *
 * idempotent — 재실행 시 모든 도메인 데이터를 deleteMany 후 다시 시드.
 *  (FK 순서: Order → Meal → DailyEntry → Project)
 *
 * ADR-0005: snapshot은 박제 시점의 entries로 한 번만 빌드, 이후 수정 X.
 */

import {
  PrismaClient,
  type DailyEntry,
  type Meal,
  type MealSlot,
  type OrderStatus,
  type Project,
} from '@prisma/client';
import { buildSnapshot } from '../src/order/snapshot/snapshot.builder';

const prisma = new PrismaClient();

// ─────────────────────────── 0. 상수 — frontend mock 1:1 ───────────────────────────

// frontend/src/lib/mock/images.ts MOCK_PROJECT_COVERS — 외부 Unsplash URL.
// frontend는 next.config.ts의 remotePatterns로 그대로 next/image 노출 (시연 표지 다양).
// backend ZIP export는 외부 URL을 fs.read 못 하므로 export.service에서 placeholder fallback
// (backend/seed-assets/cover.jpg) 적용 — 운영 시 사용자가 backend storage에 업로드한 경로면 정상 처리.
const MOCK_PROJECT_COVERS = [
  'https://images.unsplash.com/photo-1490818387583-1baba5e638af?w=800&q=80',
  'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800&q=80',
  'https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=800&q=80',
  'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=800&q=80',
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
];

// frontend/src/lib/mock/images.ts MOCK_FOOD_PHOTOS — 동일 정책.
const MOCK_FOOD_PHOTOS = [
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80',
  'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600&q=80',
  'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=600&q=80',
  'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=600&q=80',
  'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=600&q=80',
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600&q=80',
  'https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=600&q=80',
  'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&q=80',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=600&q=80',
  'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=600&q=80',
  'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=600&q=80',
  'https://images.unsplash.com/photo-1432139509613-5c4255815697?w=600&q=80',
  'https://images.unsplash.com/photo-1551782450-a2132b4ba21d?w=600&q=80',
  'https://images.unsplash.com/photo-1519996529931-28324d5a630e?w=600&q=80',
  'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&q=80',
  'https://images.unsplash.com/photo-1484723091739-30a097e8f929?w=600&q=80',
  'https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=600&q=80',
  'https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&q=80',
  'https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=600&q=80',
  'https://images.unsplash.com/photo-1576749872435-ff88a71c1ae2?w=600&q=80',
];

// 활성 프로젝트 entries 보유 날짜 — frontend/src/lib/mock/entries.ts RECORD_DATES
const ACTIVE_RECORD_DATES = [
  '2026-02-01', '2026-02-03', '2026-02-05', '2026-02-08', '2026-02-10',
  '2026-02-13', '2026-02-15', '2026-02-18', '2026-02-22', '2026-02-25',
  '2026-02-28',
  '2026-03-02', '2026-03-05', '2026-03-08', '2026-03-11', '2026-03-14',
  '2026-03-17', '2026-03-20', '2026-03-23', '2026-03-26', '2026-03-29',
  '2026-04-01', '2026-04-04', '2026-04-06', '2026-04-08', '2026-04-10',
  '2026-04-12', '2026-04-15', '2026-04-17', '2026-04-19', '2026-04-21',
  '2026-04-23', '2026-04-25', '2026-04-26',
];

// frontend mock 회고 풀
const REFLECTIONS = [
  '야식을 피했더니 아침이 가벼웠다.',
  '회식이 있었지만 한 잔만 마셨다. 작은 승리.',
  '비 오는 날의 따뜻한 죽 한 그릇이 좋았다.',
  '산책 30분, 마음이 조금 풀렸다.',
  '오늘은 사진을 못 찍었지만 기록은 남기고 싶어서.',
  '업무가 바빠서 점심을 거의 못 챙겼다. 내일은 미리 도시락을.',
  '주말이라 그런지 마음이 한결 여유로웠다. 오랜만에 직접 요리.',
  '체중계가 살짝 올라가서 속상했지만, 그래도 기록은 남긴다.',
  '오늘은 단백질을 의식적으로 챙겨봤다.',
  '친구와 만나서 외식. 메뉴 선택이 아쉬움.',
  '가벼운 운동 후 먹은 한 끼가 가장 맛있었다.',
  '물을 2L 가까이 마신 하루.',
  '달콤한 게 너무 당겼지만 과일로 바꿔봤다.',
  '출근 전 아침을 빼먹었다. 점심이 폭주.',
  '조용한 저녁. 책 한 권과 함께.',
  '오늘은 그냥 그런 하루였다. 기록만이라도.',
  '운동 후 단백질 섭취 — 닭가슴살이 든든했다.',
  '회사 동료들과 점심. 메뉴는 평범했다.',
  '오늘 컨디션이 안 좋아서 가볍게.',
  '어젯밤 야식의 후폭풍이 컸다. 아침을 거의 못 먹음.',
];

const FOOD_NAMES_BY_SLOT: Record<MealSlot, string[]> = {
  breakfast: ['오트밀 한 그릇', '토스트와 계란', '그릭 요거트 보울', '두유 스무디', '사과 한 알'],
  lunch: ['닭가슴살 샐러드', '현미 김밥', '참치 비빔밥', '두부 김치', '냉면 한 그릇'],
  dinner: ['김치찌개', '연어 스테이크', '닭갈비', '쌀국수', '야채 카레'],
  snack: ['방울토마토', '프로틴 바', '삶은 달걀', '아몬드 한 줌', '그릭 요거트'],
};

// ─────────────────────────── 1. 프로젝트 시드 ───────────────────────────

interface ProjectSeed {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  status: 'active' | 'completed';
  coverImagePath: string | null;
  /** 이 프로젝트에 대한 entries 시드 여부 (활성 + admin 시드 주문이 박제할 종료들) */
  withEntries: boolean;
}

const PROJECTS: ProjectSeed[] = [
  // 활성 1건 — frontend mock/project.ts ACTIVE_SEED
  {
    id: 'mock-project-active-001',
    name: '2026 봄 다이어트',
    startDate: '2026-02-01',
    endDate: '2026-04-30',
    status: 'active',
    coverImagePath: '/images/covers/cover-spring.jpg',
    withEntries: true,
  },
  // 종료 6건 — frontend mock/completed-projects.ts MOCK_COMPLETED_BOOKS
  // (admin 주문 8건이 모두 이 프로젝트들 + 활성 1을 가리킴)
  {
    id: 'mock-project-winter-2025',
    name: '2025 겨울 다이어트',
    startDate: '2025-11-01',
    endDate: '2026-01-31',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[0],
    withEntries: true,
  },
  {
    id: 'mock-project-fall-2025',
    name: '2025 가을 컨디션 회복',
    startDate: '2025-08-15',
    endDate: '2025-10-31',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[4],
    withEntries: true,
  },
  {
    id: 'mock-project-summer-2025',
    name: '2025 여름 가벼운 한 권',
    startDate: '2025-06-01',
    endDate: '2025-08-14',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[2],
    withEntries: true,
  },
  {
    id: 'mock-project-spring-2025',
    name: '2025 봄 첫 다이어트',
    startDate: '2025-03-01',
    endDate: '2025-05-31',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[1],
    withEntries: true,
  },
  {
    id: 'mock-project-winter-2024',
    name: '2024 겨울 정리',
    startDate: '2024-11-01',
    endDate: '2025-02-28',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[3],
    withEntries: true,
  },
  {
    id: 'mock-project-fall-2024',
    name: '2024 가을 한 줄',
    startDate: '2024-08-01',
    endDate: '2024-10-31',
    status: 'completed',
    coverImagePath: null, // placeholder 검증
    withEntries: true,
  },
  // 03-history 추가 종료 프로젝트 (주문 없음 → entries 불필요. 03 카드 그리드 시연용)
  // frontend mock/history.ts EXTRA_BOOKS — latestOrderStatus 분포 화면 검증
  {
    id: 'mock-project-summer-2024',
    name: '2024 여름 첫 도전',
    startDate: '2024-05-01',
    endDate: '2024-07-31',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[0],
    withEntries: false,
  },
  {
    id: 'mock-project-spring-2024',
    name: '2024 봄 가벼운 한 권',
    startDate: '2024-03-01',
    endDate: '2024-04-30',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[2],
    withEntries: false,
  },
  {
    id: 'mock-project-winter-2023',
    name: '2023 겨울 결심',
    startDate: '2023-12-01',
    endDate: '2024-02-29',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[1],
    withEntries: false,
  },
  {
    id: 'mock-project-fall-2023',
    name: '2023 가을 한 줄',
    startDate: '2023-09-01',
    endDate: '2023-11-30',
    status: 'completed',
    coverImagePath: MOCK_PROJECT_COVERS[4],
    withEntries: false,
  },
  {
    id: 'mock-project-summer-2023',
    name: '2023 여름 휴가 정리',
    startDate: '2023-06-01',
    endDate: '2023-08-31',
    status: 'completed',
    coverImagePath: null,
    withEntries: false,
  },
];

// ─────────────────────────── 2. 주문 시드 ───────────────────────────

interface OrderSeed {
  id: string;
  projectId: string;
  rangeStart: string;
  rangeEnd: string;
  status: OrderStatus;
  createdAt: string; // ISO
}

// frontend mock/admin.ts DEFAULT_ORDER_SEEDS — 8건, status 4종 모두 분포
const ORDER_SEEDS: OrderSeed[] = [
  // pending 3
  {
    id: 'mock-admin-order-001abc',
    projectId: 'mock-project-active-001',
    rangeStart: '2026-02-01',
    rangeEnd: '2026-04-26',
    status: 'pending',
    createdAt: '2026-04-26T09:14:00.000Z',
  },
  {
    id: 'mock-admin-order-002def',
    projectId: 'mock-project-winter-2025',
    rangeStart: '2025-11-01',
    rangeEnd: '2026-01-31',
    status: 'pending',
    createdAt: '2026-04-25T17:33:00.000Z',
  },
  {
    id: 'mock-admin-order-003ghi',
    projectId: 'mock-project-fall-2025',
    rangeStart: '2025-08-15',
    rangeEnd: '2025-10-31',
    status: 'pending',
    createdAt: '2026-04-24T11:42:00.000Z',
  },
  // processing 2
  {
    id: 'mock-admin-order-004jkl',
    projectId: 'mock-project-summer-2025',
    rangeStart: '2025-06-01',
    rangeEnd: '2025-08-14',
    status: 'processing',
    createdAt: '2026-04-22T08:20:00.000Z',
  },
  {
    id: 'mock-admin-order-005mno',
    projectId: 'mock-project-spring-2025',
    rangeStart: '2025-03-01',
    rangeEnd: '2025-05-31',
    status: 'processing',
    createdAt: '2026-04-20T15:08:00.000Z',
  },
  // completed 2
  {
    id: 'mock-admin-order-006pqr',
    projectId: 'mock-project-winter-2024',
    rangeStart: '2024-11-01',
    rangeEnd: '2025-02-28',
    status: 'completed',
    createdAt: '2026-04-15T10:00:00.000Z',
  },
  {
    id: 'mock-admin-order-007stu',
    projectId: 'mock-project-fall-2024',
    rangeStart: '2024-08-01',
    rangeEnd: '2024-10-31',
    status: 'completed',
    createdAt: '2026-04-10T14:35:00.000Z',
  },
  // cancelled 1
  {
    id: 'mock-admin-order-008vwx',
    projectId: 'mock-project-fall-2025',
    rangeStart: '2025-08-15',
    rangeEnd: '2025-09-15',
    status: 'cancelled',
    createdAt: '2026-04-08T09:00:00.000Z',
  },
];

// ─────────────────────────── 3. entries / meals 빌더 ───────────────────────────

// frontend mock/entries.ts와 동일한 결정 가능 패턴 (Math.random 미사용 — 매 시드 동일 결과)
type Pattern =
  | 'full'
  | 'two'
  | 'lunch-only'
  | 'macros-null'
  | 'no-image'
  | 'empty-slot'
  | 'no-meals';

function seedFromDate(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return y * 10000 + m * 100 + d;
}

function pickPattern(seed: number): Pattern {
  // 시연 다양성과 사진 노출 균형 — 사진 있는 패턴(full/two/empty-slot) 비중 ↑
  // mock 시절보다 사진 누락이 두드러지는 회귀 정정 (사용자 피드백)
  const k = seed % 12;
  if (k < 6) return 'full'; // 50% — 4슬롯 풀 + 사진
  if (k < 9) return 'two'; // 25% — 2슬롯 + 사진 (breakfast/dinner)
  if (k === 9) return 'macros-null'; // 8% — 사진 있음 + macros 일부 null
  if (k === 10) return 'lunch-only'; // 8% — 점심만 시연
  return 'empty-slot'; // 8% — 2슬롯(lunch/dinner) + 사진
  // 'no-image'·'no-meals'는 빈도 0 (시연 인상 ↓ — 필요 시 별도 시연용 entry 1~2개 박제 권장)
}

function pickFoodPhoto(seed: number): string {
  const idx = ((seed % MOCK_FOOD_PHOTOS.length) + MOCK_FOOD_PHOTOS.length) % MOCK_FOOD_PHOTOS.length;
  return MOCK_FOOD_PHOTOS[idx];
}

function pickFoodName(slot: MealSlot, seed: number): string {
  const pool = FOOD_NAMES_BY_SLOT[slot];
  const idx = ((seed % pool.length) + pool.length) % pool.length;
  return pool[idx];
}

function pickReflection(seed: number): string | null {
  if (seed % 7 === 0) return null;
  const idx = ((seed % REFLECTIONS.length) + REFLECTIONS.length) % REFLECTIONS.length;
  return REFLECTIONS[idx];
}

function pickWeight(seed: number, dayIndex: number, totalDays: number): number | null {
  if (seed % 5 === 1) return null;
  const start = 70.0;
  const end = 65.0;
  const progress = totalDays > 0 ? Math.min(dayIndex / totalDays, 1) : 0;
  const noise = ((seed % 9) - 4) * 0.08;
  const w = start + (end - start) * progress + noise;
  return Math.round(w * 10) / 10;
}

interface MealRow {
  slot: MealSlot;
  foodName: string | null;
  imagePath: string | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
}

function buildMealsForDate(seed: number, pattern: Pattern): MealRow[] {
  const slots: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  const baseMacros = {
    breakfast: { c: 35, p: 18, f: 9, cal: 290 },
    lunch: { c: 60, p: 32, f: 14, cal: 520 },
    dinner: { c: 55, p: 38, f: 18, cal: 580 },
    snack: { c: 12, p: 6, f: 4, cal: 110 },
  };
  const wiggle = ((seed % 7) - 3) / 100;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  function full(slot: MealSlot): MealRow {
    const m = baseMacros[slot];
    return {
      slot,
      foodName: pickFoodName(slot, seed),
      imagePath: pickFoodPhoto(seed + slot.length),
      carbs: round1(m.c * (1 + wiggle * 5)),
      protein: round1(m.p * (1 + wiggle * 5)),
      fat: round1(m.f * (1 + wiggle * 5)),
      calories: Math.round(m.cal * (1 + wiggle * 5)),
    };
  }
  function macrosNull(slot: MealSlot): MealRow {
    const f = full(slot);
    return { ...f, protein: null, calories: null };
  }
  function noImage(slot: MealSlot): MealRow {
    const f = full(slot);
    return { ...f, imagePath: null };
  }
  // empty 슬롯은 DB에 row 자체를 만들지 않는다 (frontend mock의 isMealEmpty 객체와 의미 동일).
  // → buildMeals가 채울 슬롯 목록만 반환하면 됨.

  const rows: MealRow[] = [];
  switch (pattern) {
    case 'full':
      for (const s of slots) rows.push(full(s));
      break;
    case 'two':
      rows.push(full('breakfast'), full('dinner'));
      break;
    case 'lunch-only':
      rows.push(full('lunch'));
      break;
    case 'macros-null':
      // snack 만 비우고 나머지 3슬롯 macros-null
      rows.push(macrosNull('breakfast'), macrosNull('lunch'), macrosNull('dinner'));
      break;
    case 'no-image':
      rows.push(noImage('breakfast'), noImage('lunch'), noImage('dinner'));
      break;
    case 'empty-slot':
      // lunch/dinner 만 채움
      rows.push(full('lunch'), full('dinner'));
      break;
    case 'no-meals':
      // 0건 — 슬롯 placeholder 검증
      break;
  }
  return rows;
}

// ─────────────────────────── 4. 종료 프로젝트 entries 시프트 ───────────────────────────

/**
 * frontend book-preview.ts의 shiftEntriesToProject 패턴 — 활성 프로젝트 entries 풀(2026-02-01~)을
 * 종료 프로젝트의 startDate부터 시프트해 같은 결정 가능 데이터를 재사용.
 *
 * 시프트 결과가 종료 프로젝트 기간 [startDate, endDate] 안에 들어오는 entries만 채택.
 * (예: 2024 가을 한 줄 [08-01 ~ 10-31] 약 92일 → 활성 풀의 첫 92일치만 시프트되어 채워짐)
 */
function shiftedDates(projectStart: string, projectEnd: string): string[] {
  const sourceStart = new Date('2026-02-01T00:00:00.000Z');
  const targetStart = new Date(`${projectStart}T00:00:00.000Z`);
  const targetEnd = new Date(`${projectEnd}T00:00:00.000Z`);
  const offsetMs = targetStart.getTime() - sourceStart.getTime();
  const out: string[] = [];
  for (const iso of ACTIVE_RECORD_DATES) {
    const orig = new Date(`${iso}T00:00:00.000Z`);
    const shifted = new Date(orig.getTime() + offsetMs);
    if (shifted.getTime() >= targetStart.getTime() && shifted.getTime() <= targetEnd.getTime()) {
      out.push(shifted.toISOString().slice(0, 10));
    }
  }
  return out;
}

// ─────────────────────────── 5. 메인 시드 함수 ───────────────────────────

async function main(): Promise<void> {
  console.log('[seed] 시작');
  const t0 = Date.now();

  // 5.0 conditional skip — 이미 데이터가 있으면 시드 건너뜀.
  // 평가관 시연 시 입력한 데이터가 컨테이너 재기동마다 삭제되는 회귀 차단.
  // 시드를 강제로 다시 박제하려면: docker-compose down -v (postgres volume 삭제) 또는 SEED_FORCE=1 env.
  const existing = await prisma.project.count();
  if (existing > 0 && process.env.SEED_FORCE !== '1') {
    console.log(`[seed] 이미 ${existing}개 프로젝트 — 시드 건너뜀 (SEED_FORCE=1로 강제 가능)`);
    return;
  }

  // 5.1 idempotent — 기존 데이터 모두 삭제 (FK 순서 역순). 빈 DB이거나 SEED_FORCE=1일 때만 실행.
  await prisma.order.deleteMany({});
  await prisma.meal.deleteMany({});
  await prisma.dailyEntry.deleteMany({});
  await prisma.project.deleteMany({});
  console.log('[seed] 기존 데이터 삭제 완료');

  // 5.2 프로젝트 — 12건 모두 insert
  for (const p of PROJECTS) {
    await prisma.project.create({
      data: {
        id: p.id,
        name: p.name,
        startDate: parseDateOnly(p.startDate),
        endDate: parseDateOnly(p.endDate),
        status: p.status,
        coverImagePath: p.coverImagePath,
      },
    });
  }
  console.log(`[seed] 프로젝트 ${PROJECTS.length}건 생성`);

  // 5.3 entries + meals — withEntries:true 프로젝트만
  // 캐시 — 주문 snapshot 박제 시 다시 조회 없이 재사용
  const entriesByProject = new Map<string, Array<DailyEntry & { meals: Meal[] }>>();

  for (const p of PROJECTS) {
    if (!p.withEntries) continue;

    const dates =
      p.id === 'mock-project-active-001'
        ? ACTIVE_RECORD_DATES
        : shiftedDates(p.startDate, p.endDate);

    const totalDays = Math.max(1, dates.length);
    const created: Array<DailyEntry & { meals: Meal[] }> = [];

    for (let i = 0; i < dates.length; i++) {
      const date = dates[i];
      const seed = seedFromDate(date) + i;
      const pattern = pickPattern(seed);
      const weight = pickWeight(seed, i, totalDays);
      const reflection = pickReflection(seed);
      const mealRows = buildMealsForDate(seed, pattern);

      const entry = await prisma.dailyEntry.create({
        data: {
          projectId: p.id,
          date: parseDateOnly(date),
          weight,
          reflection,
          meals: {
            create: mealRows.map((m) => ({
              slot: m.slot,
              foodName: m.foodName,
              imagePath: m.imagePath,
              carbs: m.carbs,
              protein: m.protein,
              fat: m.fat,
              calories: m.calories,
            })),
          },
        },
        include: { meals: true },
      });
      created.push(entry);
    }
    entriesByProject.set(p.id, created);
    console.log(`[seed] '${p.name}' entries ${created.length}건`);
  }

  // 5.4 주문 — snapshot은 OrderService와 동일 buildSnapshot으로 박제 (ADR-0005)
  // 상태별 *At 타임스탬프는 frontend admin mock의 seedToDetail 규칙 재사용.
  for (const o of ORDER_SEEDS) {
    const project = await prisma.project.findUniqueOrThrow({ where: { id: o.projectId } });
    const rangeStart = parseDateOnly(o.rangeStart);
    const rangeEnd = parseDateOnly(o.rangeEnd);

    // 박제 대상 entries — 캐시에서 [rangeStart, rangeEnd] 필터, date asc, meals 활성만.
    // (시드는 deletedAt 절대 안 채우므로 모든 row가 활성 — 필터 단순.)
    const all = entriesByProject.get(o.projectId) ?? [];
    const entriesInRange = all
      .filter((e) => e.date.getTime() >= rangeStart.getTime() && e.date.getTime() <= rangeEnd.getTime())
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    if (entriesInRange.length === 0) {
      // 시드 정의 자체의 문제 — 표면화. (실 백엔드라면 EMPTY_ORDER_RANGE 422)
      throw new Error(
        `[seed] order ${o.id}: 박제 대상 entries 0건 (project=${o.projectId} ${o.rangeStart}~${o.rangeEnd})`,
      );
    }

    const createdAt = new Date(o.createdAt);
    const snapshot = buildSnapshot({
      project,
      rangeStart,
      rangeEnd,
      entries: entriesInRange,
      createdAt,
    });

    const transitions = computeTransitions(o.status, createdAt);

    await prisma.order.create({
      data: {
        id: o.id,
        projectId: o.projectId,
        rangeStart,
        rangeEnd,
        status: o.status,
        processingAt: transitions.processingAt,
        completedAt: transitions.completedAt,
        cancelledAt: transitions.cancelledAt,
        // Order.createdAt은 박제 createdAt과 동기화 (시연 시각 일치)
        createdAt,
        // Json 컬럼 — Prisma는 객체 그대로 받음 (cast 불필요, but 타입 호환 위해 assertion)
        snapshot: snapshot as unknown as object,
      },
    });
  }
  console.log(`[seed] 주문 ${ORDER_SEEDS.length}건 생성 (snapshot 박제 완료)`);

  const ms = Date.now() - t0;
  console.log(`[seed] 완료 (${ms}ms)`);
}

// ─────────────────────────── 6. 헬퍼 ───────────────────────────

/** 'YYYY-MM-DD' → UTC 자정 Date (Prisma @db.Date 컬럼과 동일 기준) */
function parseDateOnly(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

/** status에 따른 전이 타임스탬프 — frontend admin mock seedToDetail 동일 규칙 */
function computeTransitions(
  status: OrderStatus,
  createdAt: Date,
): { processingAt: Date | null; completedAt: Date | null; cancelledAt: Date | null } {
  const plus = (ms: number) => new Date(createdAt.getTime() + ms);
  switch (status) {
    case 'pending':
      return { processingAt: null, completedAt: null, cancelledAt: null };
    case 'processing':
      return { processingAt: plus(30 * 60 * 1000), completedAt: null, cancelledAt: null };
    case 'completed':
      return {
        processingAt: plus(30 * 60 * 1000),
        completedAt: plus(24 * 60 * 60 * 1000),
        cancelledAt: null,
      };
    case 'cancelled':
      return { processingAt: null, completedAt: null, cancelledAt: plus(60 * 60 * 1000) };
  }
}

// ─────────────────────────── entrypoint ───────────────────────────

main()
  .catch((e) => {
    console.error('[seed] 실패:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
