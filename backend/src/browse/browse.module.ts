import { Module } from '@nestjs/common';
import { BrowseController } from './browse.controller';
import { BrowseService } from './browse.service';

/**
 * Browse 도메인 모듈.
 * PrismaModule 은 전역(@Global)이라 별도 import 없이 PrismaService 주입됨.
 * AppModule 에 import 등록은 lead 가 머지 시 처리.
 */
@Module({
  controllers: [BrowseController],
  providers: [BrowseService],
  exports: [BrowseService],
})
export class BrowseModule {}
