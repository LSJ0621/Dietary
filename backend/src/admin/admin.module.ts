import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminDashboardController } from './admin-dashboard.controller';
import { AdminService } from './admin.service';

/**
 * Admin 도메인 모듈.
 * PrismaModule 은 전역(@Global)이라 별도 import 없이 PrismaService 주입됨.
 * AppModule 에 import 등록은 lead 가 머지 시 처리.
 *
 * 컨트롤러 분리 이유 — AdminController 는 prefix `admin/orders` 라
 * `admin/dashboard` 와 prefix 가 충돌. 같은 도메인 폴더에 두어 모듈 단위로 합친다.
 */
@Module({
  controllers: [AdminController, AdminDashboardController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
