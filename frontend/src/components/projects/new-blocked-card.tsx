"use client";

// 06-projects-form §5.6 — NewBlocked 분기.
// "이미 펼쳐둔 책이 있어요. 한 번에 한 권만 쓸 수 있어요."
// 1차 액션: "지금 책 보러 가기" → /project
// 2차 액션: "지금 책 닫기" → CloseProjectDialog → /projects/new 다시 진입 가능
//
// 폼(5.1·5.2·5.3·5.4·5.5)은 비노출 — 본 카드만 단독으로.

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookLock, X } from "lucide-react";
import { toast } from "sonner";
import { BusinessError } from "@/lib/api/client";
import { closeProject } from "@/lib/api/project";
import { CloseProjectDialog } from "./close-project-dialog";

interface Props {
  activeProjectId: string;
}

export function NewBlockedCard({ activeProjectId }: Props) {
  const router = useRouter();
  const [closeOpen, setCloseOpen] = useState(false);

  const handleClose = useCallback(async () => {
    try {
      await closeProject(activeProjectId);
      toast.success("책을 닫았어요. 이제 새 책을 시작할 수 있어요.");
      // 같은 라우트로 router.refresh — RSC가 다시 getActiveProject() 호출하면
      // mock 슬롯이 null이라 New 빈 폼이 나타난다.
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof BusinessError
          ? err.message
          : "책 닫기에 실패했어요. 잠시 후 다시 시도해 주세요.";
      toast.error(msg);
    }
  }, [activeProjectId, router]);

  return (
    <section className="projects-form-blocked" aria-live="polite">
      <div className="projects-form-blocked-icon" aria-hidden="true">
        <BookLock size={28} strokeWidth={1.4} />
      </div>
      <h2 className="projects-form-blocked-title">
        이미 펼쳐둔 책이 있어요.
      </h2>
      <p className="projects-form-blocked-body">
        한 번에 한 권만 쓸 수 있어요. 지금 책을 마저 채우거나, 닫고 새 책을
        시작할 수 있어요.
      </p>
      <div className="projects-form-blocked-actions">
        <Link href="/project" className="projects-form-blocked-primary">
          지금 책 보러 가기
          <ArrowRight size={14} strokeWidth={1.7} />
        </Link>
        <button
          type="button"
          className="projects-form-blocked-secondary"
          onClick={() => setCloseOpen(true)}
        >
          <X size={13} strokeWidth={1.7} />
          지금 책 닫기
        </button>
      </div>
      <CloseProjectDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        onConfirm={handleClose}
      />
    </section>
  );
}
