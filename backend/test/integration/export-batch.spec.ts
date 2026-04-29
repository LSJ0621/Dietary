import './setup';
import { PassThrough } from 'stream';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildOrder } from '../fixtures/order.factory';
import { ExportService } from '../../src/export/export.service';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Export batch 통합 테스트 — docs/api/07-export.md §2 (부분 성공 정책).
 *
 * 의도:
 *  - 다중 ZIP 의 폴더 prefix(`order-{id}/`) 가 archive 엔트리 이름에 정확히 들어가는가.
 *  - 부분 성공 정책 — 한 건 실패해도 나머지는 ZIP에 담김.
 *  - 실패 건은 DB 컬럼(`lastExportFailureCode`/`lastExportFailureAt`)에 영구 박제.
 *  - 성공 건은 두 컬럼 NULL 로 리셋 (재시도 성공 케이스 정리).
 */
describe('integration: ExportService — createExportBatch', () => {
  /** archiver 결과를 Buffer 로 모아 반환 */
  async function archiveToBuffer(archive: any): Promise<Buffer> {
    const sink = new PassThrough();
    const chunks: Buffer[] = [];
    sink.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve, reject) => {
      sink.on('end', () => resolve(Buffer.concat(chunks)));
      sink.on('error', reject);
      archive.on('error', reject);
    });
    archive.pipe(sink);
    await archive.finalize();
    return done;
  }

  function makeSnapshotWithoutImages() {
    return {
      orderMetadata: {
        createdAt: '2026-04-25T01:00:00.000Z',
        projectId: 'cuid_p1',
        projectName: '일괄 추출',
        projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
        orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
      },
      bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
      cover: {
        title: '일괄 추출',
        period: '2026.02.01 ~ 2026.04.30',
        coverSourcePath: null,
        startWeight: null,
        endWeight: null,
      },
      dailyPages: [
        {
          date: '2026-02-01',
          weight: 70,
          reflection: '시작',
          meals: { breakfast: null, lunch: null, dinner: null, snack: null },
        },
      ],
      summary: {
        totalRecordedDays: 1,
        averageCalories: 0,
        averageMacros: { carbs: 0, protein: 0, fat: 0 },
        weightChange: -4.8,
        weightSeries: [{ date: '2026-02-01', weight: 70 }],
      },
    };
  }

  const exportService = new ExportService(
    integrationPrisma as unknown as PrismaService,
  );

  it('주문 수 × manifest 엔트리 — 폴더 prefix `order-{id}/` 패턴 일치', async () => {
    // Order partial unique 제약(pending/processing 프로젝트당 1건) 회피 — 프로젝트 분리
    const project1 = await integrationPrisma.project.create({
      data: buildProject({ name: '일괄 추출 1', status: 'completed' }),
    });
    const project2 = await integrationPrisma.project.create({
      data: buildProject({ name: '일괄 추출 2', status: 'active' }),
    });
    const o1 = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: project1.id,
        status: 'pending',
        snapshot: makeSnapshotWithoutImages(),
      }),
    });
    const o2 = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: project2.id,
        status: 'processing',
        snapshot: makeSnapshotWithoutImages(),
      }),
    });

    const { archive, filename, success, failed } =
      await exportService.createExportBatch([o1.id, o2.id]);

    // 파일명 패턴 — books-batch-YYYYMMDD.zip (KST 기준)
    expect(filename).toMatch(/^books-batch-\d{8}\.zip$/);
    expect(success).toEqual([o1.id, o2.id]);
    expect(failed).toEqual([]);

    const buf = await archiveToBuffer(archive);
    // ZIP local file header 시그니처
    expect(buf.length).toBeGreaterThan(0);
    expect(buf.slice(0, 2).toString('ascii')).toBe('PK');
    // 폴더 prefix 가 있는 manifest 두 개가 ZIP 헤더 텍스트로 들어가야 한다
    expect(buf.includes(Buffer.from(`order-${o1.id}/manifest.json`))).toBe(true);
    expect(buf.includes(Buffer.from(`order-${o2.id}/manifest.json`))).toBe(true);

    // 성공 건은 lastExportFailure* 가 NULL 로 리셋 (재시도 성공 케이스 정리)
    const o1After = await integrationPrisma.order.findUnique({
      where: { id: o1.id },
    });
    expect(o1After?.lastExportFailureCode).toBeNull();
    expect(o1After?.lastExportFailureAt).toBeNull();
  });

  it('ids 중 하나가 미존재 — 부분 성공: 나머지는 ZIP, 실패 건은 failed 배열 + DB 박제', async () => {
    const project = await integrationPrisma.project.create({
      data: buildProject(),
    });
    const o1 = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: project.id,
        status: 'pending',
        snapshot: makeSnapshotWithoutImages(),
      }),
    });

    const { archive, success, failed } = await exportService.createExportBatch([
      o1.id,
      'cuid_missing',
    ]);

    // 부분 성공: o1 만 ZIP에, missing 은 failed
    expect(success).toEqual([o1.id]);
    expect(failed).toEqual([
      {
        id: 'cuid_missing',
        errorCode: 'ORDER_NOT_FOUND',
        message: expect.any(String),
      },
    ]);

    const buf = await archiveToBuffer(archive);
    expect(buf.includes(Buffer.from(`order-${o1.id}/manifest.json`))).toBe(true);
    // missing 폴더가 ZIP 헤더에 없어야 함
    expect(
      buf.includes(Buffer.from(`order-cuid_missing/manifest.json`)),
    ).toBe(false);
  });

  it('soft delete 된 주문 — 부분 성공으로 분리되며 활성 주문만 ZIP', async () => {
    // Order partial unique 제약 회피를 위해 프로젝트 두 개 사용
    const project1 = await integrationPrisma.project.create({
      data: buildProject({ status: 'completed' }),
    });
    const project2 = await integrationPrisma.project.create({
      data: buildProject({ status: 'active' }),
    });
    const o1 = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: project1.id,
        status: 'pending',
        snapshot: makeSnapshotWithoutImages(),
      }),
    });
    const o2 = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: project2.id,
        status: 'pending',
        snapshot: makeSnapshotWithoutImages(),
      }),
    });
    await integrationPrisma.order.update({
      where: { id: o2.id },
      data: { deletedAt: new Date() },
    });

    const { success, failed } = await exportService.createExportBatch([
      o1.id,
      o2.id,
    ]);

    expect(success).toEqual([o1.id]);
    expect(failed).toEqual([
      { id: o2.id, errorCode: 'ORDER_NOT_FOUND', message: expect.any(String) },
    ]);

    // o2 (soft deleted) 의 lastExportFailure* 는 박제. update 는 deletedAt 무관 적용됨.
    const o2After = await integrationPrisma.order.findUnique({
      where: { id: o2.id },
    });
    expect(o2After?.lastExportFailureCode).toBe('ORDER_NOT_FOUND');
    expect(o2After?.lastExportFailureAt).toBeInstanceOf(Date);
  });
});
