import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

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
