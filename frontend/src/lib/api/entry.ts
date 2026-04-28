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
  deleteMockEntry,
  putMockEntry,
} from "@/lib/mock/entry-form";
import { uploadMockMealImage } from "@/lib/mock/upload";
import { apiFetch, BusinessError, shouldUseMock } from "./client";

// 진입 시 단건 조회. 404(ENTRY_NOT_FOUND)면 null (NewEntry 분기).
// 02-project의 getEntry와 같은 시그니처 — 동일 함수로 묶지 않은 이유: 05-entry는 form 도메인 결합.
export async function getEntry(
  projectId: string,
  date: string,
): Promise<DailyEntry | null> {
  if (shouldUseMock()) {
    return findEntryByDate(date);
  }
  try {
    const res = await apiFetch(`/projects/${projectId}/entries/${date}`);
    return (await res.json()) as DailyEntry;
  } catch (err) {
    if (err instanceof BusinessError && err.code === "ENTRY_NOT_FOUND") {
      return null;
    }
    throw err;
  }
}

// 멱등 upsert — 본문은 EntryFormBody. 빈 본문은 클라이언트에서 막지만,
// 서버 단에서도 422 EMPTY_ENTRY로 응답 → 토스트 안전망(§5.5).
// apiFetch가 비-2xx를 BusinessError로 변환하므로 호출자는 mock·실 백엔드 양쪽에서
// `err instanceof BusinessError && err.code === "EMPTY_ENTRY"` 동일 분기 사용.
export async function putEntry(
  projectId: string,
  date: string,
  body: EntryFormBody,
): Promise<DailyEntry> {
  if (shouldUseMock()) {
    return putMockEntry(projectId, date, body);
  }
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
//
// 멀티파트 필드명은 백엔드 컨벤션에 맞춰 "file" 고정 (docs/api/02-daily-entry.md §5).
// 06-projects-form 표지 업로드(project.ts)도 동일하게 "file"을 사용해 단일 진실 유지.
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
  form.append("file", file);
  const res = await apiFetch(
    `/projects/${projectId}/entries/${date}/meals/${slot}/image`,
    { method: "POST", body: form },
  );
  return (await res.json()) as MealImageUploadResponse;
}

