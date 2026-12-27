/**
 * «اقتراحاتي»: a teacher's own «اقترح ميزة» ideas with the status and reply an admin gave them
 * (api-server routes/feedback.ts `GET /feedback/mine`). The status list is the API's, pinned by
 * ideaReplies.test.ts, because this app cannot import the server's file.
 */
// apiClient reaches React Native at module scope, so it is loaded inside the calls: the status list
// above must stay importable by node:test (same shape as services/features.ts).
const apiFetch: typeof import('./apiClient').apiFetch = async (...args) => (await import('./apiClient')).apiFetch(...args);

export const IDEA_STATUSES = ['received', 'planned', 'built', 'not_now'] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

const LABELS: Record<IdeaStatus, { ar: string; en: string }> = {
  received: { ar: 'وصلتنا', en: 'Received' },
  planned: { ar: 'مخطّط لها', en: 'Planned' },
  built: { ar: 'نفّذناها', en: 'Built' },
  not_now: { ar: 'ليس الآن', en: 'Not now' },
};

export function ideaStatusLabel(status: IdeaStatus | string, lang: 'ar' | 'en'): string {
  const l = (LABELS as Record<string, { ar: string; en: string }>)[status];
  return l ? l[lang] : status;
}

export interface MyIdea {
  id: string;
  comment: string;
  status: IdeaStatus;
  reply: string;
  createdAt: string;
  answeredAt: string | null;
  unseen: boolean;
}

export const MY_IDEAS_KEY = ['my-ideas'] as const;
export const MY_IDEAS_SUMMARY_KEY = ['my-ideas-summary'] as const;

async function readOk<T>(res: Response, action: string): Promise<T> {
  if (!res.ok) throw new Error(`${action} failed: ${res.status}`);
  return (await res.json()) as T;
}

export async function getMyIdeas(): Promise<MyIdea[]> {
  const body = await readOk<{ items: MyIdea[] }>(await apiFetch('/feedback/mine'), 'Loading your ideas');
  return body.items;
}

export async function getMyIdeasSummary(): Promise<{ total: number; unseen: number }> {
  return readOk(await apiFetch('/feedback/mine?summary=1'), 'Loading your ideas');
}

export async function markMyIdeasSeen(): Promise<void> {
  await readOk(await apiFetch('/feedback/mine/seen', { method: 'POST' }), 'Marking your ideas as seen');
}

/** Admin only: answer an idea with a status and/or a one-line reply (PATCH /feedback/:id). */
export async function answerIdea(
  id: string,
  body: { status?: IdeaStatus; reply?: string },
): Promise<{ changed: boolean; status: IdeaStatus; reply: string }> {
  const res = await apiFetch(`/feedback/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  if (!res.ok) {
    let detail = '';
    try { detail = ((await res.json()) as { error?: string }).error ?? ''; } catch { /* not JSON */ }
    throw new Error(detail || `Answering the idea failed: ${res.status}`);
  }
  return (await res.json()) as { changed: boolean; status: IdeaStatus; reply: string };
}
