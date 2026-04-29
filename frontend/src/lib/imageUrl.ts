// docs/screens/README §2.8 — 서버 이미지 경로를 브라우저 src로 변환.
// `/images/...`·http(s) 절대 경로는 그대로 통과, 그 외 `data/...`는 backend static URL로 변환.

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("/")) return path; // public/ 자산
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  // backend 정적 서빙은 /api 안 거침 (main.ts useStaticAssets prefix '/static/').
  // NEXT_PUBLIC_API_URL이 /api로 끝나든 안 끝나든 동일 결과 보장.
  const raw = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
  const origin = raw.replace(/\/api\/?$/, "").replace(/\/$/, "");
  return `${origin}/static/${path.replace(/^data\//, "")}`;
}
