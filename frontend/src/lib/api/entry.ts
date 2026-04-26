// 05-entry — 일일 기록 작성·편집 API 래퍼.
// 모든 함수가 shouldUseMock() 분기 — 백엔드 붙으면 dead branch 정리.
//
// 명세 §6 데이터 출처 매핑:
// - getEntry: GET /projects/{id}/entries/{date} (404 → null = NewEntry)
// - putEntry: PUT /projects/{id}/entries/{date} (멱등 upsert)
// - deleteEntry: DELETE /projects/{id}/entries/{date}
// - uploadMealImage: POST /projects/{id}/entries/{date}/meals/{slot}/image

import type { DailyEntry, MealSlot } from "@/lib/types/project";
import type {
  EntryFormBody,
  MealImageUploadResponse,
} from "@/lib/types/entry-form";
import { findEntryByDate } from "@/lib/mock/entries";
import {
  MockBusinessError,
  deleteMockEntry,
  putMockEntry,
} from "@/lib/mock/entry-form";
import { uploadMockMealImage } from "@/lib/mock/upload";
import { apiFetch, shouldUseMock } from "./client";

// 진입 시 단건 조회. 404면 null (NewEntry 분기).
// 02-project의 getEntry와 같은 시그니처 — 동일 함수로 묶지 않은 이유: 05-entry는 form 도메인 결합.
export async function getEntry(
  projectId: string,
  date: string,
): Promise<DailyEntry | null> {
  if (shouldUseMock()) {
    return findEntryByDate(date);
  }
  const res = await apiFetch(`/projects/${projectId}/entries/${date}`);
  if (res.status === 404) return null;
  return (await res.json()) as DailyEntry;
}

// 멱등 upsert — 본문은 EntryFormBody. 빈 본문은 클라이언트에서 막지만,
// 서버 단에서도 422 EMPTY_ENTRY로 응답 → 토스트 안전망(§5.5).
export async function putEntry(
  projectId: string,
  date: string,
  body: EntryFormBody,
): Promise<DailyEntry> {
  if (shouldUseMock()) {
    return putMockEntry(projectId, date, body);
  }
  // 실제 백엔드 단계: 422 등 비-2xx는 client.ts의 apiFetch가 throw하지만,
  // 422 응답에서 body의 code를 추출해 MockBusinessError와 같은 모양으로 던지려면
  // apiFetch 시그니처 보강 필요(BE-E1 후보). 지금은 mock 경로만 검증.
  const res = await apiFetch(`/projects/${projectId}/entries/${date}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return (await res.json()) as DailyEntry;
}

export async function deleteEntry(
  projectId: string,
  date: string,
): Promise<void> {
  if (shouldUseMock()) {
    return deleteMockEntry(projectId, date);
  }
  await apiFetch(`/projects/${projectId}/entries/${date}`, {
    method: "DELETE",
  });
}

// 사진 업로드 — File 객체를 multipart로 전송. mock 단계는 200ms 후 Unsplash URL 반환.
// apiFetch가 body가 FormData면 Content-Type을 자동으로 비워 브라우저가 boundary를 부여한다.
export async function uploadMealImage(
  projectId: string,
  date: string,
  slot: MealSlot,
  file: File,
): Promise<MealImageUploadResponse> {
  if (shouldUseMock()) {
    return uploadMockMealImage(slot, file);
  }
  const form = new FormData();
  form.append("image", file);
  const res = await apiFetch(
    `/projects/${projectId}/entries/${date}/meals/${slot}/image`,
    { method: "POST", body: form },
  );
  return (await res.json()) as MealImageUploadResponse;
}

// 외부에서 422 EMPTY_ENTRY 식별을 위해 재export.
export { MockBusinessError };
