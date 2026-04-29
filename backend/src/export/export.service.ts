import { Injectable } from '@nestjs/common';
import { Order } from '@prisma/client';
import archiver from 'archiver';
import * as fs from 'fs';
import * as path from 'path';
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
 *  1. 주문 조회
 *  2. snapshot → manifest 변환 위임 (manifest.builder)
 *  3. archiver 로 ZIP 스트림 구성 (manifest.json + 이미지 파일들)
 *
 * archive 는 finalize() 하지 않고 호출자(controller) 에 그대로 넘긴다.
 * controller 가 res 에 pipe 한 후 finalize() 를 호출 — 응답 헤더 설정과 스트림 흐름이
 * 한 곳에서 묶여야 안전하기 때문.
 *
 * 상태 정책:
 *  - status 검증 없음. pending 포함 모든 상태에서 ZIP 생성 가능.
 *  - "ZIP 다운로드 성공 → 처리 중 전이"는 클라이언트가 시퀀스로 보장(export → start-processing 순).
 *
 * 에러 정책:
 *  - ORDER_NOT_FOUND(404)  — id 매치 실패 또는 soft delete
 *  - EXPORT_FAILED(500)    — 이미지 파일이 디스크에 없을 때 (snapshot 의 sourcePath 불일치)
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

  /**
   * 디스크의 원본 이미지를 archive 의 ZIP 상대경로로 복사.
   *
   * sourcePath 분기:
   *  - 디스크에 실제 파일이 있으면(사용자 업로드 `data/images/...` 등) → 그대로 사용
   *  - 그 외(http/https URL · 프론트 public 경로 `/images/...` 같은 시드용) → seed-assets placeholder
   *
   * "파일 없으면 placeholder" 정책으로 일반화 — 시드/시연 견고성을 우선하고,
   * 사용자 업로드는 cwd 기준 상대경로라 자연스럽게 첫 분기로 흡수된다.
   *
   * placeholder 경로는 `process.cwd()` 기준 — Docker(`/app`) · 로컬 dev(backend 디렉토리)
   * 양쪽에서 동일 동작. seed-assets/{cover,meal}.jpg 는 backend 루트에 위치.
   */
  private appendImage(
    archive: archiver.Archiver,
    sourcePath: string,
    destPath: string,
  ): void {
    let resolved = sourcePath;
    const isHttp =
      sourcePath.startsWith('http://') || sourcePath.startsWith('https://');
    if (isHttp || !fs.existsSync(resolved)) {
      const placeholder =
        destPath.startsWith('images/') && destPath !== 'images/cover.jpg'
          ? 'meal.jpg'
          : 'cover.jpg';
      resolved = path.join(process.cwd(), 'seed-assets', placeholder);
    }
    if (!fs.existsSync(resolved)) {
      // placeholder 자체도 없는 진짜 환경 문제 — 운영 안전망
      throw new BusinessException(
        ErrorCode.EXPORT_FAILED,
        500,
        '이미지 파일을 찾을 수 없습니다.',
        { sourcePath, destPath, resolved },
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
