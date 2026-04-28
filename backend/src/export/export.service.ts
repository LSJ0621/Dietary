import { Injectable } from '@nestjs/common';
import { Order, OrderStatus } from '@prisma/client';
import archiver from 'archiver';
import * as fs from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { OrderSnapshot } from '../order/snapshot/order-snapshot.types';
import { buildManifest } from './manifest/manifest.builder';
import { Manifest } from './manifest/manifest.types';

/**
 * Export 도메인 서비스 — docs/api/07-export.md.
 *
 * 책임:
 *  1. 주문 조회 + 상태 검증 (pending 은 거부 — 운영 안전 장치 EXPORT_NOT_AVAILABLE)
 *  2. snapshot → manifest 변환 위임 (manifest.builder)
 *  3. archiver 로 ZIP 스트림 구성 (manifest.json + 이미지 파일들)
 *
 * archive 는 finalize() 하지 않고 호출자(controller) 에 그대로 넘긴다.
 * controller 가 res 에 pipe 한 후 finalize() 를 호출 — 응답 헤더 설정과 스트림 흐름이
 * 한 곳에서 묶여야 안전하기 때문.
 *
 * 에러 정책:
 *  - ORDER_NOT_FOUND(404)        — id 매치 실패 또는 soft delete
 *  - EXPORT_NOT_AVAILABLE(422)   — status === 'pending'. processing/completed 만 허용
 *  - EXPORT_FAILED(500)          — 이미지 파일이 디스크에 없을 때 (snapshot 의 sourcePath 불일치)
 */
@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 주문 ZIP 스트림 생성.
   * 반환된 archive 는 아직 finalize 되지 않은 상태 — 호출자가 pipe 후 finalize 한다.
   */
  async createExport(
    orderId: string,
  ): Promise<{ archive: archiver.Archiver; filename: string }> {
    const order = await this.requireOrder(orderId);
    this.assertExportAvailable(order);

    const snapshot = order.snapshot as unknown as OrderSnapshot;
    const manifest = buildManifest(order.id, snapshot);

    const archive = archiver('zip', { zlib: { level: 9 } });

    // manifest.json 은 메모리 직렬화 — 작은 텍스트라 압축 효율 무관
    archive.append(stringifyManifest(manifest), { name: 'manifest.json' });

    // 커버 이미지 — snapshot 에 sourcePath 가 있을 때만 첨부
    if (snapshot.cover.coverSourcePath && manifest.cover.coverImagePath) {
      this.appendImage(
        archive,
        snapshot.cover.coverSourcePath,
        manifest.cover.coverImagePath,
      );
    }

    // 끼니 이미지 — snapshot/manifest dailyPages 는 동일 인덱스 가정 (builder 가 1:1 변환)
    for (let i = 0; i < snapshot.dailyPages.length; i++) {
      const snapPage = snapshot.dailyPages[i];
      const manPage = manifest.dailyPages[i];
      for (const slot of SLOTS) {
        const snapMeal = snapPage.meals[slot];
        const manMeal = manPage.meals[slot];
        if (
          snapMeal &&
          manMeal &&
          snapMeal.photoSourcePath &&
          manMeal.photoPath
        ) {
          this.appendImage(archive, snapMeal.photoSourcePath, manMeal.photoPath);
        }
      }
    }

    return {
      archive,
      filename: `order-${orderId}.zip`,
    };
  }

  // ─────────────────────────── 내부 헬퍼 ───────────────────────────

  private async requireOrder(id: string): Promise<Order> {
    const order = await this.prisma.order.findFirst({
      where: { id, deletedAt: null },
    });
    if (!order) {
      throw new BusinessException(
        ErrorCode.ORDER_NOT_FOUND,
        404,
        '주문을 찾을 수 없습니다.',
      );
    }
    return order;
  }

  /** pending 은 운영 안전 장치로 거부. processing/completed 만 ZIP 다운로드 허용. */
  private assertExportAvailable(order: Order): void {
    if (order.status === OrderStatus.pending) {
      throw new BusinessException(
        ErrorCode.EXPORT_NOT_AVAILABLE,
        422,
        '처리 시작 전 주문은 익스포트할 수 없습니다.',
      );
    }
  }

  /**
   * 디스크의 원본 이미지를 archive 의 ZIP 상대경로로 복사.
   * 파일이 없으면 EXPORT_FAILED(500) — docs/api/07-export.md 에러 표.
   *
   * 외부 URL(http/https)은 fs path가 아니라 fs.read 불가 → 시드/시연용 placeholder fallback.
   * 실제 운영에선 사용자 업로드가 backend storage(절대 경로)에 저장되므로 정상 처리.
   * placeholder 경로(`/app/seed-assets/{cover,meal}.jpg`)는 backend Dockerfile COPY로 컨테이너에 포함.
   */
  private appendImage(
    archive: archiver.Archiver,
    sourcePath: string,
    destPath: string,
  ): void {
    let resolved = sourcePath;
    if (sourcePath.startsWith('http://') || sourcePath.startsWith('https://')) {
      resolved = destPath.startsWith('images/') && destPath !== 'images/cover.jpg'
        ? '/app/seed-assets/meal.jpg'
        : '/app/seed-assets/cover.jpg';
    }
    if (!fs.existsSync(resolved)) {
      throw new BusinessException(
        ErrorCode.EXPORT_FAILED,
        500,
        '이미지 파일을 찾을 수 없습니다.',
        { sourcePath, destPath },
      );
    }
    archive.file(resolved, { name: destPath });
  }
}

// ─────────────────────────── 모듈 외부 헬퍼 ───────────────────────────

const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

/** manifest.json 본문 — 가독성 위해 2-space indent */
function stringifyManifest(manifest: Manifest): string {
  return JSON.stringify(manifest, null, 2);
}
