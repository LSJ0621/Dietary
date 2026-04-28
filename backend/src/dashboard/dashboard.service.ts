import { Injectable } from '@nestjs/common';
import { OrderStatus, Project, ProjectStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DashboardActiveResponseDto,
  DashboardCompletedResponseDto,
  DashboardResponseDto,
} from './dto/dashboard-response.dto';

/**
 * Dashboard 도메인 서비스 — docs/api/03-dashboard.md.
 *
 * 단일 엔드포인트(GET /dashboard) 가 state(active/completed/empty) 로 분기.
 * 분기 판정 순서(api/03 §"분기 판정 로직"):
 *  1) 자동 종료 lazy 전이 — endDate < today 인 active 를 일괄 completed 로
 *  2) 활성 프로젝트(status='active' AND deletedAt IS NULL) 1건 → "active"
 *  3) 종료 프로젝트 중 가장 최근(endDate desc) 1건 +
 *     처리 미완(pending/processing) 주문이 없으면 → "completed"
 *     (미완 주문이 있으면 → "empty" — 진입 조건상 hasUnprocessedOrder 는 항상 false)
 *  4) 그 외 → "empty"
 *
 * 자동 종료는 ProjectService 와 별도로 자체 수행 (lead 지시).
 */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(): Promise<DashboardResponseDto> {
    // 1) lazy 자동 종료 — 분기 판정 전에 항상 실행 (api/01 FR-L1-P03 일관성)
    await this.transitionExpiredActive();

    // 2) 활성 프로젝트 우선
    const active = await this.prisma.project.findFirst({
      where: { status: ProjectStatus.active, deletedAt: null },
    });
    if (active) {
      return this.buildActiveResponse(active);
    }

    // 3) 가장 최근 종료 프로젝트 (endDate 기준 — docs §"분기 판정 로직" 2번)
    const completed = await this.prisma.project.findFirst({
      where: { status: ProjectStatus.completed, deletedAt: null },
      orderBy: { endDate: 'desc' },
    });
    if (completed) {
      const unprocessedCount = await this.prisma.order.count({
        where: {
          projectId: completed.id,
          deletedAt: null,
          status: { in: [OrderStatus.pending, OrderStatus.processing] },
        },
      });
      // 미완 주문이 있으면 주문 제안 카드를 띄우지 않으므로 empty 로 폴백 (docs §1.2 진입 조건)
      if (unprocessedCount > 0) {
        return { state: 'empty' };
      }
      return this.buildCompletedResponse(completed);
    }

    // 4) 둘 다 없음
    return { state: 'empty' };
  }

  // ─────────────────────────── active 응답 빌더 ───────────────────────────

  private async buildActiveResponse(
    project: Project,
  ): Promise<DashboardActiveResponseDto> {
    // 한 번의 조회로 metrics 전부를 계산 (조회 전용 도메인이라 트랜잭션 불필요)
    const entries = await this.prisma.dailyEntry.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { date: 'asc' },
      select: { date: true, weight: true },
    });

    const totalDays = daysBetweenInclusive(project.startDate, project.endDate);
    const recordedDays = entries.length;
    const progressPercentage =
      totalDays > 0 ? round2((recordedDays / totalDays) * 100) : 0;

    // 체중이 기록된 entry 만 분리 — currentWeight·startWeight·chart 산출 기반
    const weighted = entries.filter(
      (e): e is { date: Date; weight: number } => e.weight !== null,
    );
    const startWeight = weighted.length > 0 ? round2(weighted[0].weight) : null;
    const currentWeight =
      weighted.length > 0 ? round2(weighted[weighted.length - 1].weight) : null;
    const weightChange =
      startWeight !== null && currentWeight !== null
        ? round2(currentWeight - startWeight)
        : null;

    const chart = weighted.map((e) => ({
      date: formatDateOnly(e.date),
      weight: round2(e.weight),
    }));

    const streak = computeStreak(entries.map((e) => e.date));

    // BE-H1 — 오늘 entry 존재 여부. 이미 가져온 entries 의 date 만 비교해 추가 쿼리 없음.
    const todayMs = todayDateOnly().getTime();
    const recordedToday = entries.some((e) => e.date.getTime() === todayMs);

    // BE-H4 — 활성 프로젝트의 미처리 주문 존재 여부. count 쿼리 1회만 추가.
    const unprocessedCount = await this.prisma.order.count({
      where: {
        projectId: project.id,
        deletedAt: null,
        status: { in: [OrderStatus.pending, OrderStatus.processing] },
      },
    });

    return {
      state: 'active',
      project: {
        id: project.id,
        name: project.name,
        startDate: formatDateOnly(project.startDate),
        endDate: formatDateOnly(project.endDate),
        // BE-H2 — 표지 흡수
        coverImagePath: project.coverImagePath,
      },
      metrics: {
        currentWeight,
        startWeight,
        weightChange,
        streak,
        totalDays,
        recordedDays,
        progressPercentage,
        chart,
        recordedToday,
      },
      hasUnprocessedOrder: unprocessedCount > 0,
    };
  }

  // ─────────────────────────── completed 응답 빌더 ───────────────────────────

  private async buildCompletedResponse(
    project: Project,
  ): Promise<DashboardCompletedResponseDto> {
    const entries = await this.prisma.dailyEntry.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { date: 'asc' },
      select: { date: true, weight: true },
    });

    const weighted = entries.filter(
      (e): e is { date: Date; weight: number } => e.weight !== null,
    );
    const startWeight = weighted.length > 0 ? weighted[0].weight : null;
    const currentWeight =
      weighted.length > 0 ? weighted[weighted.length - 1].weight : null;
    const weightChange =
      startWeight !== null && currentWeight !== null
        ? round2(currentWeight - startWeight)
        : null;

    return {
      state: 'completed',
      project: {
        id: project.id,
        name: project.name,
        startDate: formatDateOnly(project.startDate),
        endDate: formatDateOnly(project.endDate),
        // BE-H2(case B) — 자동 주문 제안 카드 썸네일용. active 응답과 동일 출처
        coverImagePath: project.coverImagePath,
        totalRecordedDays: entries.length,
        weightChange,
      },
      // 본 분기 진입 조건상 항상 false (docs §1.2)
      hasUnprocessedOrder: false,
    };
  }

  // ─────────────────────────── 자동 종료 ───────────────────────────

  /**
   * endDate < today 이면서 active 인 프로젝트들을 일괄 completed 로 전이.
   * Project Service 의 동일 로직과 중복되지 않게 Dashboard 자체 트리거.
   */
  private async transitionExpiredActive(): Promise<void> {
    await this.prisma.project.updateMany({
      where: {
        status: ProjectStatus.active,
        deletedAt: null,
        endDate: { lt: todayDateOnly() },
      },
      data: { status: ProjectStatus.completed },
    });
  }
}

// ─────────────────────────── 모듈 외부 헬퍼 ───────────────────────────

/** Prisma @db.Date(UTC 자정) → 'YYYY-MM-DD' */
function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 오늘 날짜의 UTC 자정 — 자동 종료 비교 기준 */
function todayDateOnly(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/** UTC 자정 Date 두 개 사이의 포함 일수 (endDate - startDate + 1) */
function daysBetweenInclusive(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** 소수점 두 자리 반올림 — 응답 직렬화 규칙(api/README §3.1) */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * 연속 기록일 계산 — FR-L1-DB03.
 * "마지막 기록일부터 거꾸로 세어 끊김 없이 이어진 일수."
 * 오늘 기록이 없어도 마지막 기록일을 기준점으로 삼는다.
 *
 * 입력 dates 는 asc 정렬되어 있다고 가정.
 */
function computeStreak(dates: Date[]): number {
  if (dates.length === 0) return 0;
  // 마지막(최신) 부터 거꾸로 — desc 로 보면서 "전 항목 - 현 항목 = 1일" 인 동안 카운트
  const desc = [...dates].sort((a, b) => b.getTime() - a.getTime());
  let streak = 1;
  for (let i = 1; i < desc.length; i++) {
    const prevMs = desc[i - 1].getTime();
    const curMs = desc[i].getTime();
    const dayDiff = Math.round((prevMs - curMs) / 86_400_000);
    if (dayDiff === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}
