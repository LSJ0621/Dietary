import './setup';
import { PassThrough } from 'stream';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildOrder } from '../fixtures/order.factory';
import { ExportService } from '../../src/export/export.service';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Export 통합 테스트 — DB 진실 + 실제 archiver 동작 검증.
 *
 * 의도:
 *  - service mock 으로는 archiver 가 실제 ZIP 바이트를 흘리는지 확정 불가.
 *  - 통합 레이어에서 PassThrough 로 ZIP 버퍼를 모아 헤더 시그니처 + manifest.json 진입을 검증.
 *  - 이미지가 없는 snapshot 만 사용 — 디스크 의존을 피하고 manifest 단독 흐름에 집중.
 *
 * 실행은 lead 가 일괄 처리 (docker-compose --profile test).
 */
describe('integration: Export', () => {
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

  /** 4슬롯 고정 키 + 이미지 없음(null) 인 최소 snapshot */
  function makeSnapshotWithoutImages() {
    return {
      orderMetadata: {
        createdAt: '2026-04-25T01:00:00.000Z',
        projectId: 'cuid_p1',
        projectName: '통합 프로젝트',
        projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
        orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
      },
      bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
      cover: {
        title: '통합 프로젝트',
        period: '2026.02.01 ~ 2026.04.30',
        coverSourcePath: null,
        startWeight: 70,
        endWeight: 65.2,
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

  // PrismaClient 와 PrismaService 는 구조적으로 호환 — 캐스팅으로 service 생성
  const exportService = new ExportService(
    integrationPrisma as unknown as PrismaService,
  );

  describe('createExport — 실제 ZIP 스트림', () => {
    it('processing 주문 → ZIP 시그니처(PK) + manifest.json 엔트리 포함', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject({ name: '통합 프로젝트' }),
      });
      const order = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'processing',
          snapshot: makeSnapshotWithoutImages(),
        }),
      });

      const { archive, filename } = await exportService.createExport(order.id);
      expect(filename).toBe(`order-${order.id}.zip`);

      const buf = await archiveToBuffer(archive);
      // ZIP local file header 시그니처: 0x50 0x4B 0x03 0x04 ("PK\x03\x04")
      expect(buf.length).toBeGreaterThan(0);
      expect(buf.slice(0, 2).toString('ascii')).toBe('PK');
      // 파일명은 ZIP 헤더에 평문으로 저장되므로 버퍼 내 검색 가능
      expect(buf.includes(Buffer.from('manifest.json'))).toBe(true);
    });
  });

  describe('비즈니스 검증', () => {
    it('pending 상태에서도 export 허용 (FE: export → start-processing 시퀀스)', async () => {
      // 상태 검증 제거 — ZIP 다운로드 성공 후에 처리 중으로 전이하는 UX 흐름을 위해
      // pending 단계에서도 export가 동작해야 한다.
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const order = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'pending',
          snapshot: makeSnapshotWithoutImages(),
        }),
      });

      const { archive, filename } = await exportService.createExport(order.id);
      expect(filename).toBe(`order-${order.id}.zip`);
      const buf = await archiveToBuffer(archive);
      expect(buf.slice(0, 2).toString('ascii')).toBe('PK');
    });

    it('ORDER_NOT_FOUND — id 미존재', async () => {
      await expect(
        exportService.createExport('does_not_exist'),
      ).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
    });

    it('ORDER_NOT_FOUND — soft delete 된 주문', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const order = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'processing',
          snapshot: makeSnapshotWithoutImages(),
        }),
      });
      await integrationPrisma.order.update({
        where: { id: order.id },
        data: { deletedAt: new Date() },
      });

      await expect(
        exportService.createExport(order.id),
      ).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
    });
  });
});
