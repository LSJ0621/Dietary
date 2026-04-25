-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('active', 'completed');

-- CreateEnum
CREATE TYPE "MealSlot" AS ENUM ('breakfast', 'lunch', 'dinner', 'snack');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'processing', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'active',
    "coverImagePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyEntry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "weight" DOUBLE PRECISION,
    "reflection" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "DailyEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meal" (
    "id" TEXT NOT NULL,
    "dailyEntryId" TEXT NOT NULL,
    "slot" "MealSlot" NOT NULL,
    "foodName" TEXT,
    "imagePath" TEXT,
    "carbs" DOUBLE PRECISION,
    "protein" DOUBLE PRECISION,
    "fat" DOUBLE PRECISION,
    "calories" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Meal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "rangeStart" DATE NOT NULL,
    "rangeEnd" DATE NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'pending',
    "processingAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Project_status_deletedAt_idx" ON "Project"("status", "deletedAt");

-- CreateIndex
CREATE INDEX "DailyEntry_projectId_deletedAt_idx" ON "DailyEntry"("projectId", "deletedAt");

-- CreateIndex
CREATE INDEX "Meal_dailyEntryId_deletedAt_idx" ON "Meal"("dailyEntryId", "deletedAt");

-- CreateIndex
CREATE INDEX "Order_projectId_status_deletedAt_idx" ON "Order"("projectId", "status", "deletedAt");

-- AddForeignKey
ALTER TABLE "DailyEntry" ADD CONSTRAINT "DailyEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_dailyEntryId_fkey" FOREIGN KEY ("dailyEntryId") REFERENCES "DailyEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ====== 추가 raw SQL — Prisma 스키마로 표현 불가한 제약·인덱스 ======
-- 이하 항목은 ERD README §4.5 / 도메인별 §"무결성·인덱스" / CLAUDE.md T1 카탈로그와 1:1 일치.
-- 변경 시 docs/erd 와 함께 동기화 필수.

-- CheckConstraint: 날짜 범위 정합성 (DB 레벨 강제)
ALTER TABLE "Project" ADD CONSTRAINT "project_date_range_check" CHECK ("endDate" >= "startDate");
ALTER TABLE "Order" ADD CONSTRAINT "order_range_check" CHECK ("rangeEnd" >= "rangeStart");

-- PartialUniqueIndex: 비즈니스 규칙 강제 (Prisma @@unique는 WHERE 절 미지원)
-- 1) 활성 프로젝트 동시 1개 (T1-1)
CREATE UNIQUE INDEX "project_active_unique" ON "Project" ("status")
  WHERE "status" = 'active' AND "deletedAt" IS NULL;

-- 2) DailyEntry 날짜당 1건 (T1-3)
CREATE UNIQUE INDEX "daily_entry_project_date_unique" ON "DailyEntry" ("projectId", "date")
  WHERE "deletedAt" IS NULL;

-- 3) Meal 슬롯당 1건 (T1-4)
CREATE UNIQUE INDEX "meal_daily_slot_unique" ON "Meal" ("dailyEntryId", "slot")
  WHERE "deletedAt" IS NULL;

-- 4) 주문 처리 미완(pending/processing) 프로젝트당 1건 (T1-7)
CREATE UNIQUE INDEX "order_active_unique" ON "Order" ("projectId")
  WHERE "status" IN ('pending', 'processing') AND "deletedAt" IS NULL;
