// Order 픽스처 빌더 — snapshot은 docs/spec/manifest-schema 와 일치하는 빈 셸.
// 실제 도메인 작업 시 OrderSnapshot 타입을 정의하면 여기서도 그 타입을 재사용한다.

export type OrderStatusLiteral = 'pending' | 'processing' | 'completed' | 'cancelled';

export interface BuildOrderInput {
  projectId: string;
  rangeStart?: Date;
  rangeEnd?: Date;
  /** 주문 수량(권). 생략 시 기본 1. */
  quantity?: number;
  status?: OrderStatusLiteral;
  snapshot?: Record<string, unknown>;
  /** 일괄 ZIP 추출 실패 추적 컬럼 (실패 마크 박제 시드용) */
  lastExportFailureCode?: string | null;
  lastExportFailureAt?: Date | null;
}

const EMPTY_SNAPSHOT = {
  orderMetadata: {},
  bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
  cover: {
    title: '',
    period: '',
    coverSourcePath: null,
    startWeight: null,
    endWeight: null,
  },
  dailyPages: [],
  summary: {
    totalRecordedDays: 0,
    averageCalories: 0,
    averageMacros: { carbs: 0, protein: 0, fat: 0 },
    weightChange: 0,
    weightSeries: [],
  },
};

export function buildOrder(input: BuildOrderInput) {
  return {
    projectId: input.projectId,
    rangeStart: input.rangeStart ?? new Date('2026-01-01'),
    rangeEnd: input.rangeEnd ?? new Date('2026-01-31'),
    quantity: input.quantity ?? 1,
    status: input.status ?? 'pending',
    snapshot: (input.snapshot ?? EMPTY_SNAPSHOT) as object,
    lastExportFailureCode: input.lastExportFailureCode ?? null,
    lastExportFailureAt: input.lastExportFailureAt ?? null,
  };
}
