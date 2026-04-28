// 07-projects-list §3.2 — `/projects/{id}` redirect 라우트.
// 화면이 아니다. RSC가 fetch 후 즉시 redirect만 수행.
//   - 활성  → /project   (활성은 단일 활성이라 id 없이 진입)
//   - 종료  → /history/{id}
//   - 404   → notFound()
//
// 사용자가 URL을 손에 쥘 때(공유·북마크) 어디로 가야 할지 모르는 모호함을 본 라우트가 흡수.
//
// **주의**: Next.js의 `redirect()`는 내부적으로 NEXT_REDIRECT 라는 특별한 에러를 throw 한다.
// `try/catch`로 `getProject` 만 감싸지 않으면 `redirect()`도 잡혀버려 무한 진입 루프가 발생.
// 그래서 try/catch는 fetch 단계에만, redirect는 그 바깥에서.

import { notFound, redirect } from "next/navigation";
import { BusinessError } from "@/lib/api/client";
import { getProject } from "@/lib/api/project";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ProjectIdRedirectPage({ params }: PageProps) {
  const { id } = await params;

  // PROJECT_NOT_FOUND만 notFound로, 다른 에러는 throw 그대로 (Next.js error.tsx 경로).
  const project = await getProject(id).catch((err) => {
    if (err instanceof BusinessError && err.code === "PROJECT_NOT_FOUND") {
      return null;
    }
    throw err;
  });
  if (!project) notFound();

  if (project.status === "active") {
    redirect("/project");
  }
  redirect(`/history/${id}`);
}
