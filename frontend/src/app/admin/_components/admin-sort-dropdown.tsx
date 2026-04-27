"use client";

// 09-admin §5.1 — 정렬 드롭다운(최신순 / 오래된 순).
// 정렬 키는 createdAt 한 가지 (API 06 §1: "정렬 키는 createdAt 한 가지로 한정").
// shadcn DropdownMenu(base-ui) 사용 — 02-project sort 패턴과 동일.

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AdminOrderSort } from "@/lib/types/admin";

interface Props {
  current: AdminOrderSort;
  onChange: (next: AdminOrderSort) => void;
}

const LABEL: Record<AdminOrderSort, string> = {
  "createdAt:desc": "최신순",
  "createdAt:asc": "오래된 순",
};

export function AdminSortDropdown({ current, onChange }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        // base-ui Trigger는 child-as-asChild 기본이 아니라 button을 직접 렌더해야 함.
        // shadcn 표준 trigger는 자체 버튼 스타일이 없어 우리 클래스를 그대로 부여.
        className="diet-admin-sort-trigger"
        aria-label="정렬 옵션"
      >
        {LABEL[current]}
        <ChevronDown size={14} strokeWidth={1.7} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => onChange("createdAt:desc")}
          data-active={current === "createdAt:desc" ? "true" : undefined}
        >
          {LABEL["createdAt:desc"]}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onChange("createdAt:asc")}
          data-active={current === "createdAt:asc" ? "true" : undefined}
        >
          {LABEL["createdAt:asc"]}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
