// DailyEntry 픽스처 빌더.

export interface BuildDailyEntryInput {
  projectId: string;
  date?: Date;
  weight?: number | null;
  reflection?: string | null;
}

export function buildDailyEntry(input: BuildDailyEntryInput) {
  return {
    projectId: input.projectId,
    date: input.date ?? new Date('2026-01-15'),
    weight: input.weight ?? null,
    reflection: input.reflection ?? null,
  };
}
