import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
// 표준 import 경로 — schema.prisma의 generator output 기본값(node_modules/.prisma/client) 활용
import { PrismaClient } from '@prisma/client';

/**
 * Prisma 단일 진입점.
 * NestJS 라이프사이클에 맞춰 connect/disconnect.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
