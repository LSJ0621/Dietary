import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectModule } from './project/project.module';
import { BrowseModule } from './browse/browse.module';

@Module({
  imports: [PrismaModule, ProjectModule, BrowseModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
