import type { Report } from "@bug-replay/recorder";

const API = ""; // same origin; Vite proxies it in development
export type Group = { id: number; name: string; message: string; count: number;
  last_seen: string; project: string };
export type Session = { id: string; url: string; created_at: string };

async function get(path: string) {
  const res = await fetch(API + path).catch(() => {
    throw new Error(`Couldn’t reach the API. Check that it is running.`);
  });
  if (res.status === 401) throw new Error("Your session ended. Reload the page to sign in.");
  if (!res.ok) throw new Error(`The API returned ${res.status}. Try again.`);
  return res;
}
export const getGroups = async (): Promise<Group[]> => (await get("/admin/groups")).json();
export const getSessions = async (id: number): Promise<Session[]> =>
  (await get(`/admin/groups/${id}/sessions`)).json();

export async function getReport(id: string): Promise<Report> {
  const res = await get(`/admin/sessions/${id}`);
  const reader = res.body!.pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // uploads are untrusted: stop a small file that unpacks into a huge one
    if ((size += value.length) > 10_000_000) throw new Error("This recording is too large to open.");
    parts.push(value);
  }
  return JSON.parse(await new Blob(parts).text());
}
