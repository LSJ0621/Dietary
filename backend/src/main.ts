import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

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
