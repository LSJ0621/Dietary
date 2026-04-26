// 04-book-preview 컨트롤 바 (§5.1).
// "다른 책 보기" Select + "구간 조정" 두 날짜 입력 + "적용" 버튼.
// "주문하기"는 본 컨트롤 바에 두지 않음(§5.1) — 책 마지막 페이지가 종결부.
//
// §3.2 호출 트리거:
// - Select 변경 → 즉시 호출 (URL 갱신)
// - 구간 입력 → "적용" 클릭 시에만 호출. blur 자동 호출 X.

"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ProjectOptions } from "@/lib/types/book-preview";

interface Props {
  options: ProjectOptions;
  selectedProjectId: string;
  rangeStart: string;
  rangeEnd: string;
  // 프로젝트 기간 — 입력 min/max 제약
  projectStart: string;
  projectEnd: string;
  onProjectChange: (id: string) => void;
  onRangeApply: (start: string, end: string) => void;
}

export function ControlBar({
  options,
  selectedProjectId,
  rangeStart,
  rangeEnd,
  projectStart,
  projectEnd,
  onProjectChange,
  onRangeApply,
}: Props) {
  // 입력은 로컬 상태에서 보관 — "적용" 클릭 시에만 부모로 전파(§3.2 트리거 단일화).
  // prop이 바뀌면 부모(book-preview-shell)가 `key`로 본 컴포넌트를 reset하므로
  // 본 컴포넌트 내부에서는 prop → state 재동기화 코드를 두지 않는다 (React 19 권장 패턴).
  const [draftStart, setDraftStart] = useState(rangeStart);
  const [draftEnd, setDraftEnd] = useState(rangeEnd);

  const dirty = draftStart !== rangeStart || draftEnd !== rangeEnd;
  // 끝 < 시작은 적용 X (§10 INVALID_RANGE는 백엔드 응답 측에서도 잡지만 클라에서 한 번 더)
  const invalid = draftEnd < draftStart;

  return (
    <div className="diet-book-controls">
      <div className="diet-book-control-group">
        <label className="diet-book-control-label">다른 책 보기</label>
        <Select
          value={selectedProjectId}
          onValueChange={(v) => v && onProjectChange(v)}
        >
          <SelectTrigger className="diet-book-control-select">
            <SelectValue placeholder="책을 선택해 주세요">
              {/* base-ui Select는 SelectValue에 명시적 자식이 없으면 raw value를 노출.
                  옵션 풀에서 현재 id에 해당하는 이름을 직접 매핑해 표시. */}
              {(() => {
                const all = [
                  ...(options.active ? [options.active] : []),
                  ...options.completed,
                ];
                return (
                  all.find((p) => p.id === selectedProjectId)?.name ?? "책을 선택해 주세요"
                );
              })()}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.active && (
              <SelectGroup>
                <SelectLabel>지금 펼친 책</SelectLabel>
                <SelectItem value={options.active.id}>
                  {options.active.name}
                </SelectItem>
              </SelectGroup>
            )}
            {options.completed.length > 0 && (
              <SelectGroup>
                <SelectLabel>지나온 책</SelectLabel>
                {options.completed.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
      </div>

      <div className="diet-book-control-group is-range">
        <label className="diet-book-control-label">구간 조정</label>
        <div className="diet-book-control-range">
          <input
            type="date"
            className="diet-book-control-date"
            value={draftStart}
            min={projectStart}
            max={projectEnd}
            onChange={(e) => setDraftStart(e.target.value)}
            aria-label="시작 날짜"
          />
          <span aria-hidden="true">~</span>
          <input
            type="date"
            className="diet-book-control-date"
            value={draftEnd}
            min={projectStart}
            max={projectEnd}
            onChange={(e) => setDraftEnd(e.target.value)}
            aria-label="끝 날짜"
          />
          <button
            type="button"
            className="diet-book-control-apply"
            onClick={() => onRangeApply(draftStart, draftEnd)}
            disabled={!dirty || invalid}
          >
            <Check size={14} strokeWidth={1.8} />
            적용
          </button>
        </div>
        {invalid && (
          <p className="diet-book-control-hint" role="status">
            끝나는 날짜가 시작 날짜보다 빠르면 안 돼요.
          </p>
        )}
      </div>
    </div>
  );
}
