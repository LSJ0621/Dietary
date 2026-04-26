// 백엔드 fetch wrapper. 현재는 mock 단계라 호출되지 않지만 시그니처만 확정해 둔다.

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export async function apiFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${path}`);
  }
  return res;
}

export function shouldUseMock(): boolean {
  // 기본은 mock. 환경변수 NEXT_PUBLIC_USE_MOCK=false 일 때만 실제 호출.
  return process.env.NEXT_PUBLIC_USE_MOCK !== "false";
}
