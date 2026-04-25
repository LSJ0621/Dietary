import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * E2E smoke — 전역 Pipe·Filter·라우팅 검증 (test-strategy.md §2 ③).
 * 도메인 분기 검증은 단위가 책임지므로 happy path 1건만 둔다.
 *
 * 전제: AppModule 에 ProjectModule 이 등록되어 있어야 함 (lead 가 머지 시 처리).
 * 실행은 lead 가 일괄 처리 (docker-compose --profile test).
 */
describe('e2e smoke: POST /api/projects', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    // main.ts 와 동일한 전역 설정 — e2e 는 그 전역 인프라가 잘 붙는지를 검증
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api');
    await app.init();

    prisma = app.get(PrismaService);
  });

  // 다른 프로젝트(integration)와 같은 테스트 DB를 공유하므로 매 테스트 직전 정리.
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "Order", "Meal", "DailyEntry", "Project" RESTART IDENTITY CASCADE;',
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/projects — 유효 본문은 201 + 응답 직렬화 규칙 적용', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/projects')
      .send({
        name: '2026 봄 다이어트',
        startDate: '2026-02-01',
        endDate: '2026-04-30',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: '2026 봄 다이어트',
      startDate: '2026-02-01',
      endDate: '2026-04-30',
      status: 'active',
      coverImagePath: null,
    });
    // api/README §3.2 — 항상 제외 필드
    expect(res.body).not.toHaveProperty('deletedAt');
    expect(res.body).not.toHaveProperty('updatedAt');
    // api/README §4.1 — id 는 cuid 문자열
    expect(typeof res.body.id).toBe('string');
  });
});
