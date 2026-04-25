// Project 픽스처 빌더 — Prisma create input 형태로 반환.
// integration spec: `prisma.project.create({ data: buildProject() })` 식으로 사용.

export interface BuildProjectInput {
  name?: string;
  startDate?: Date;
  endDate?: Date;
  status?: 'active' | 'completed';
  coverImagePath?: string | null;
}

export function buildProject(overrides: BuildProjectInput = {}) {
  return {
    name: overrides.name ?? '테스트 프로젝트',
    startDate: overrides.startDate ?? new Date('2026-01-01'),
    endDate: overrides.endDate ?? new Date('2026-04-30'),
    status: overrides.status ?? 'active',
    coverImagePath: overrides.coverImagePath ?? null,
  };
}
