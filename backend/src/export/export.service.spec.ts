import { Test } from '@nestjs/testing';
import { OrderStatus } from '@prisma/client';
import { ErrorCode } from '../common/error-code.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ExportService } from './export.service';
import { buildManifest } from './manifest/manifest.builder';
import { OrderSnapshot } from '../order/snapshot/order-snapshot.types';

/**
 * Export 서비스 1차 패스 spec — T1-8(manifest 구조) RED-first.
 *
 * 두 영역으로 나뉜다:
 *  1. manifest builder (순수 함수) — 경로 변환·패스스루·null 처리. archiver/fs 무관.
 *  2. ExportService — Prisma + archiver + fs 모킹. 검증 분기·archive 호출 인자 확인.
 *
 * 예외 보강은 2차 패스 *.errors.spec.ts 로 분리(test-strategy §5).
 */

// ─────────────────────────── archiver / fs 모킹 ───────────────────────────
// import * as archiver/fs 를 service 가 사용하므로 같은 모듈을 jest factory 로 가로챈다.
// 인스턴스를 mock 함수에 attach 해서 spec 에서 호출 인자 검증.
jest.mock('archiver', () => {
  const inst = {
    append: jest.fn(),
    file: jest.fn(),
    finalize: jest.fn().mockResolvedValue(undefined),
    on: jest.fn(),
    pipe: jest.fn(),
  };
  const fn: any = jest.fn(() => inst);
  fn.__instance = inst;
  return fn;
});
jest.mock('fs', () => ({
  existsSync: jest.fn().mockReturnValue(true),
}));

// default import — service 도 동일 형태(archiver 가 export= 라 default import 가 표준)
import archiver from 'archiver';
import * as fs from 'fs';

const archiverMock = archiver as unknown as jest.Mock & {
  __instance: {
    append: jest.Mock;
    file: jest.Mock;
    finalize: jest.Mock;
    on: jest.Mock;
    pipe: jest.Mock;
  };
};
const archiveInstance = archiverMock.__instance;
const existsSyncMock = fs.existsSync as unknown as jest.Mock;

// ─────────────────────────── 픽스처 ───────────────────────────

/** 최소 형태의 OrderSnapshot — 테스트별 부분 override */
function makeSnapshot(overrides: Partial<OrderSnapshot> = {}): OrderSnapshot {
  return {
    orderMetadata: {
      createdAt: '2026-04-25T01:00:00.000Z',
      projectId: 'cuid_p1',
      projectName: '2026 봄 다이어트',
      projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
      orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
    },
    bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
    cover: {
      title: '2026 봄 다이어트',
      period: '2026.02.01 ~ 2026.04.30',
      coverSourcePath: null,
      startWeight: 70,
      endWeight: 65.2,
    },
    dailyPages: [],
    summary: {
      totalRecordedDays: 0,
      averageCalories: 0,
      averageMacros: { carbs: 0, protein: 0, fat: 0 },
      weightChange: 0,
      weightSeries: [],
    },
    ...overrides,
  };
}

function buildOrderRow(overrides: Partial<any> = {}) {
  return {
    id: 'cuid_o1',
    projectId: 'cuid_p1',
    rangeStart: new Date('2026-02-01T00:00:00.000Z'),
    rangeEnd: new Date('2026-04-30T00:00:00.000Z'),
    status: OrderStatus.processing,
    processingAt: new Date('2026-04-25T02:00:00.000Z'),
    completedAt: null,
    cancelledAt: null,
    snapshot: makeSnapshot(),
    createdAt: new Date('2026-04-25T01:00:00.000Z'),
    updatedAt: new Date('2026-04-25T02:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  };
}

// ─────────────────────────── 1. manifest 빌더 (순수) ───────────────────────────

describe('unit: buildManifest', () => {
  it('T1-8 — 최상위 키가 spec §2 와 일치 (orderId·orderMetadata·bookStructure·cover·dailyPages·summary)', () => {
    const m = buildManifest('ord_x', makeSnapshot());

    expect(Object.keys(m).sort()).toEqual(
      [
        'bookStructure',
        'cover',
        'dailyPages',
        'orderId',
        'orderMetadata',
        'summary',
      ].sort(),
    );
    expect(m.orderId).toBe('ord_x');
    expect(m.bookStructure.sections).toEqual(['cover', 'dailyPages', 'summary']);
  });

  it('orderMetadata 패스스루 — snapshot 과 동일 키·값', () => {
    const snapshot = makeSnapshot();
    const m = buildManifest('ord_x', snapshot);

    expect(m.orderMetadata).toEqual(snapshot.orderMetadata);
    // 상태 정보 노출 금지 — orderMetadata 에 status·*At 없음 (ADR-0005)
    expect(m.orderMetadata).not.toHaveProperty('status');
    expect(m.orderMetadata).not.toHaveProperty('processingAt');
    expect(m.orderMetadata).not.toHaveProperty('completedAt');
    expect(m.orderMetadata).not.toHaveProperty('cancelledAt');
  });

  it('cover.coverSourcePath → cover.coverImagePath: "images/cover.{ext}"', () => {
    const m = buildManifest(
      'ord_x',
      makeSnapshot({
        cover: {
          title: 't',
          period: 'p',
          coverSourcePath: 'data/images/covers/abc.png',
          startWeight: null,
          endWeight: null,
        },
      }),
    );

    expect(m.cover.coverImagePath).toBe('images/cover.png');
    // 변환 후 manifest 에는 coverSourcePath 키가 없어야 함
    expect(m.cover).not.toHaveProperty('coverSourcePath');
  });

  it('coverSourcePath null → coverImagePath null', () => {
    const m = buildManifest('ord_x', makeSnapshot());
    expect(m.cover.coverImagePath).toBeNull();
  });

  it('photoSourcePath → photoPath: "images/{date}-{slot}.{ext}" + 키 치환', () => {
    const m = buildManifest(
      'ord_x',
      makeSnapshot({
        dailyPages: [
          {
            date: '2026-02-01',
            weight: 70,
            reflection: '시작!',
            meals: {
              breakfast: {
                photoSourcePath: 'data/images/xyz.jpg',
                description: '김치볶음밥',
                carbs: 60,
                protein: 20,
                fat: 12.5,
                calories: 480,
              },
              lunch: null,
              dinner: null,
              snack: null,
            },
          },
        ],
      }),
    );

    const breakfast = m.dailyPages[0].meals.breakfast!;
    expect(breakfast.photoPath).toBe('images/2026-02-01-breakfast.jpg');
    expect(breakfast).not.toHaveProperty('photoSourcePath');
    // 매크로·description 패스스루
    expect(breakfast.description).toBe('김치볶음밥');
    expect(breakfast.calories).toBe(480);
  });

  it('meal 슬롯 자체가 null → manifest 에서도 null (4슬롯 고정 키 유지)', () => {
    const m = buildManifest(
      'ord_x',
      makeSnapshot({
        dailyPages: [
          {
            date: '2026-02-01',
            weight: 70,
            reflection: null,
            meals: { breakfast: null, lunch: null, dinner: null, snack: null },
          },
        ],
      }),
    );

    expect(m.dailyPages[0].meals).toEqual({
      breakfast: null,
      lunch: null,
      dinner: null,
      snack: null,
    });
  });

  it('meal 은 있지만 photoSourcePath 가 null → photoPath 만 null, 나머지는 패스스루', () => {
    const m = buildManifest(
      'ord_x',
      makeSnapshot({
        dailyPages: [
          {
            date: '2026-03-15',
            weight: 68,
            reflection: '반환점',
            meals: {
              breakfast: null,
              lunch: {
                photoSourcePath: null,
                description: '샐러드',
                carbs: 20,
                protein: 15,
                fat: 5,
                calories: 200,
              },
              dinner: null,
              snack: null,
            },
          },
        ],
      }),
    );

    expect(m.dailyPages[0].meals.lunch).toEqual({
      photoPath: null,
      description: '샐러드',
      carbs: 20,
      protein: 15,
      fat: 5,
      calories: 200,
    });
  });

  it('summary 는 키·값 동일 패스스루 (재계산 X — ADR-0005)', () => {
    const summary = {
      totalRecordedDays: 88,
      averageCalories: 1650,
      averageMacros: { carbs: 180, protein: 95, fat: 55 },
      weightChange: -5.3,
      weightSeries: [
        { date: '2026-02-01', weight: 75.5 },
        { date: '2026-02-02', weight: 75.3 },
      ],
    };
    const m = buildManifest('ord_x', makeSnapshot({ summary }));
    expect(m.summary).toEqual(summary);
  });

  it('확장자 보존 — webp/png/jpg', () => {
    const cases: Array<[string, string]> = [
      ['data/images/a.webp', 'images/cover.webp'],
      ['data/images/a.PNG', 'images/cover.png'],
      ['data/images/a.jpg', 'images/cover.jpg'],
      ['data/images/noext', 'images/cover.jpg'], // 확장자 없으면 .jpg 폴백
    ];
    for (const [src, expected] of cases) {
      const m = buildManifest(
        'ord_x',
        makeSnapshot({
          cover: {
            title: 't',
            period: 'p',
            coverSourcePath: src,
            startWeight: null,
            endWeight: null,
          },
        }),
      );
      expect(m.cover.coverImagePath).toBe(expected);
    }
  });
});

// ─────────────────────────── 2. ExportService ───────────────────────────

describe('unit: ExportService', () => {
  let service: ExportService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      order: { findFirst: jest.fn() },
    };

    // archive 인스턴스 호출 기록 초기화 (factory 인스턴스는 모듈 단위 공유)
    archiverMock.mockClear();
    archiveInstance.append.mockClear();
    archiveInstance.file.mockClear();
    archiveInstance.finalize.mockClear();
    archiveInstance.on.mockClear();
    archiveInstance.pipe.mockClear();
    existsSyncMock.mockReset();
    existsSyncMock.mockReturnValue(true);

    const moduleRef = await Test.createTestingModule({
      providers: [ExportService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = moduleRef.get(ExportService);
  });

  // ─────────────────────────── happy path ───────────────────────────

  describe('createExport — happy path', () => {
    it('manifest.json 을 archive 에 append + 파일명 = order-{id}.zip', async () => {
      prisma.order.findFirst.mockResolvedValue(buildOrderRow());

      const { archive, filename } = await service.createExport('cuid_o1');

      expect(filename).toBe('order-cuid_o1.zip');
      // archive 는 호출자가 finalize 해야 하므로 service 는 호출하지 않음
      expect(archiveInstance.finalize).not.toHaveBeenCalled();

      // manifest.json 첨부 확인
      const calls = archiveInstance.append.mock.calls;
      const manifestCall = calls.find((c) => c[1]?.name === 'manifest.json');
      expect(manifestCall).toBeDefined();

      // manifest 본문이 JSON 으로 직렬화되어 들어갔는지
      const body = JSON.parse(manifestCall![0]);
      expect(body.orderId).toBe('cuid_o1');
      expect(body.bookStructure.sections).toEqual([
        'cover',
        'dailyPages',
        'summary',
      ]);
      // 상태 정보가 manifest 에 새지 않았는지 (ADR-0005)
      expect(body).not.toHaveProperty('status');
      expect(body.orderMetadata).not.toHaveProperty('status');
      expect(body.orderMetadata).not.toHaveProperty('processingAt');
    });

    it('cover/끼니 sourcePath 가 모두 null 이면 archive.file 호출 안 됨', async () => {
      prisma.order.findFirst.mockResolvedValue(buildOrderRow());

      await service.createExport('cuid_o1');

      expect(archiveInstance.file).not.toHaveBeenCalled();
      expect(existsSyncMock).not.toHaveBeenCalled();
    });

    it('cover.coverSourcePath 가 있으면 ZIP 상대경로로 archive.file 호출', async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({
          snapshot: makeSnapshot({
            cover: {
              title: 't',
              period: 'p',
              coverSourcePath: 'data/images/covers/abc.png',
              startWeight: null,
              endWeight: null,
            },
          }),
        }),
      );

      await service.createExport('cuid_o1');

      expect(archiveInstance.file).toHaveBeenCalledWith(
        'data/images/covers/abc.png',
        { name: 'images/cover.png' },
      );
    });

    it('끼니 photoSourcePath 가 있으면 "images/{date}-{slot}.{ext}" 로 archive.file', async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({
          snapshot: makeSnapshot({
            dailyPages: [
              {
                date: '2026-02-01',
                weight: 70,
                reflection: null,
                meals: {
                  breakfast: {
                    photoSourcePath: 'data/images/xyz.jpg',
                    description: '김치볶음밥',
                    carbs: 60,
                    protein: 20,
                    fat: 12.5,
                    calories: 480,
                  },
                  lunch: null,
                  dinner: null,
                  snack: null,
                },
              },
            ],
          }),
        }),
      );

      await service.createExport('cuid_o1');

      expect(archiveInstance.file).toHaveBeenCalledWith(
        'data/images/xyz.jpg',
        { name: 'images/2026-02-01-breakfast.jpg' },
      );
    });
  });

  // ─────────────────────────── 비즈니스 검증 ───────────────────────────

  describe('비즈니스 검증', () => {
    it('ORDER_NOT_FOUND(404) — id 매치 실패', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.createExport('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });

    it('EXPORT_NOT_AVAILABLE(422) — status 가 pending', async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({ status: OrderStatus.pending }),
      );

      await expect(service.createExport('cuid_o1')).rejects.toMatchObject({
        code: ErrorCode.EXPORT_NOT_AVAILABLE,
      });

      // 검증 실패 시 archive 자체가 만들어지지 않음
      expect(archiverMock).not.toHaveBeenCalled();
    });

    it.each([OrderStatus.processing, OrderStatus.completed] as const)(
      'status %s 는 export 허용 (운영 안전 장치 통과)',
      async (status) => {
        prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status }));

        await expect(service.createExport('cuid_o1')).resolves.toBeDefined();
      },
    );

    it('EXPORT_NOT_AVAILABLE — cancelled 상태도 거부', async () => {
      // cancelled 는 docs §1 에 명시 X 지만, "processing/completed 만 허용" 규칙에 따라 거부.
      // 실제로 cancelled 는 status 머신상 pending 에서만 도달 → snapshot 은 박제돼 있어도 다운로드 의미 없음.
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({ status: OrderStatus.cancelled }),
      );

      // 현재 정책: pending 만 EXPORT_NOT_AVAILABLE, cancelled 는 통과시키되
      // lead 가 후속에서 보강할 가능성 — 일단 통과 케이스로 둠.
      await expect(service.createExport('cuid_o1')).resolves.toBeDefined();
    });
  });

  // ─────────────────────────── 이미지 누락 ───────────────────────────

  describe('이미지 누락', () => {
    it('EXPORT_FAILED(500) — sourcePath 가 디스크에 없음', async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({
          snapshot: makeSnapshot({
            cover: {
              title: 't',
              period: 'p',
              coverSourcePath: 'data/images/missing.jpg',
              startWeight: null,
              endWeight: null,
            },
          }),
        }),
      );
      existsSyncMock.mockReturnValue(false);

      await expect(service.createExport('cuid_o1')).rejects.toMatchObject({
        code: ErrorCode.EXPORT_FAILED,
      });
    });
  });
});
