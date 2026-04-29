// 시작 시 .env 로드 — host에서 npm run start:dev로 직접 실행 시 process.env 주입.
// docker compose 환경은 env_file/environment로 주입되므로 dotenv가 덮어쓰지 않음 (override: false 기본).
// PrismaClient는 런타임에 process.env.DATABASE_URL을 직접 읽으므로 NestFactory.create 전에 로드 필수.
import 'dotenv/config';

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'node:path';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // 끼니/표지 이미지 정적 서빙 — 업로드된 파일을 브라우저 next/image가 읽을 수 있도록.
  // 저장 위치: data/images (daily-entry.service의 IMAGE_DIR)
  // URL: http://localhost:3001/static/images/{filename}
  // globalPrefix('api')와 무관 — 정적 자산은 /static/ root에서 서빙 (imageUrl 헬퍼와 정합).
  app.useStaticAssets(path.resolve(process.cwd(), 'data'), {
    prefix: '/static/',
  });

  // CORS — frontend(http://localhost:3000)가 client-side에서 backend(http://localhost:3001)를 호출.
  // docker compose 시연/로컬 dev 모두 같은 origin 정책. ALLOWED_ORIGINS 콤마 구분 env로 확장 가능.
  app.enableCors({
    origin: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim()),
    credentials: true,
  });

  // 전역 검증 — 알 수 없는 필드 거절·자동 형변환
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  // 전역 예외 필터 — `{ statusCode, error, message, code }` 응답 모양 통일
  app.useGlobalFilters(new AllExceptionsFilter());

  // docs/api/README §1: Base URL = http://localhost:3001/api
  app.setGlobalPrefix('api');

  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
