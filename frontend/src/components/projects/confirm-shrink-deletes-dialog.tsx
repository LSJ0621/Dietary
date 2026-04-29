"use client";

// 06-projects-form §5.4 — 기간 축소 시 기록을 함께 지울지 확인하는 다이얼로그.
// 422 RANGE_SHRINK_ORPHANS_RECORDS 응답을 받으면 폼 셸이 이 다이얼로그를 연다.
// "지우고 줄이기" → 같은 본문 + confirmShrinkDeletes:true로 PATCH 재요청.
// 패턴은 close-project-dialog.tsx와 동일 — shadcn Dialog + destructive 버튼.

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ShrinkAffected } from "@/lib/types/project-form";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  affected: ShrinkAffected | null;
  pending: boolean;
  onConfirm: () => void;
}

// 다이얼로그 안에 미리 보여줄 날짜 칩 개수. 초과분은 "외 N개"로 축약.
const PREVIEW_LIMIT = 5;

export function ConfirmShrinkDeletesDialog({
  open,
  onOpenChange,
  affected,
  pending,
  onConfirm,
}: Props) {
  // affected가 null이면 다이얼로그 자체를 렌더 안 함 (open이 true여도 안전망).
  if (!affected) return null;

  const previewDates = affected.affectedDates.slice(0, PREVIEW_LIMIT);
  const remaining = affected.affectedDates.length - previewDates.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>기록을 함께 지울까요?</DialogTitle>
          <DialogDescription>
            선택한 기간 밖에 있는 기록{" "}
            <strong>{affected.affectedEntryCount}개</strong>가 책에서
            삭제돼요. 한 번 지운 기록은 되돌리기 어려우니 신중히 결정해 주세요.
          </DialogDescription>
        </DialogHeader>
        <ul
          className="projects-form-shrink-dates"
          aria-label="삭제될 날짜 목록"
        >
          {previewDates.map((d) => (
            <li key={d} className="projects-form-shrink-date-chip">
              {d}
            </li>
          ))}
          {remaining > 0 && (
            <li className="projects-form-shrink-date-more">외 {remaining}개</li>
          )}
        </ul>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            취소
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? "지우는 중…" : "지우고 줄이기"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
