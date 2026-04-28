// docs/screens/README §2.8 — 서버 이미지 경로를 브라우저 src로 변환.
// `/images/...`·http(s) 절대 경로는 그대로 통과, 그 외 `data/...`는 backend static URL로 변환.

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("/")) return path; // public/ 자산
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  // 백엔드 단계: data/images/abc.jpg → ${API_BASE}/static/images/abc.jpg
  const base = process.env.NEXT_PUBLIC_API_URL ?? "";
  return `${base}/static/${path.replace(/^data\//, "")}`;
}
