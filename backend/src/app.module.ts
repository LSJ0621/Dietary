import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectModule } from './project/project.module';
import { BrowseModule } from './browse/browse.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DailyEntryModule } from './daily-entry/daily-entry.module';
import { OrderModule } from './order/order.module';
import { AdminModule } from './admin/admin.module';
import { ExportModule } from './export/export.module';

@Module({
  imports: [PrismaModule, ProjectModule, BrowseModule, DashboardModule, DailyEntryModule, OrderModule, AdminModule, ExportModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
