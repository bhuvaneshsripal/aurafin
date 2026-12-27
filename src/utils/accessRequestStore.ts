// Remembers the Request access form in this browser: what was typed (so closing the popup loses
// nothing) and, after sending, which email the request was for. Storage can be blocked, so every
// call is allowed to fail quietly.
const DRAFT = 'aurafin-access-draft';
const SENT = 'aurafin-access-sent';

export type AccessDraft = { name: string; email: string; phone: string; purpose: string; reasons: string[] };
export type SentRequest = { email: string; at: number };

const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage is blocked: the form still works */
  }
};

export const loadDraft = (): AccessDraft => {
  const d = read<Partial<AccessDraft>>(DRAFT);
  return { name: d?.name ?? '', email: d?.email ?? '', phone: d?.phone ?? '', purpose: d?.purpose ?? '', reasons: Array.isArray(d?.reasons) ? d.reasons : [] };
};
export const saveDraft = (draft: AccessDraft) => write(DRAFT, draft);

/** The last request sent from this browser, if it was within the past 7 days. */
export const recentRequest = (): SentRequest | null => {
  const s = read<SentRequest>(SENT);
  return s?.email && Date.now() - s.at < 7 * 86_400_000 ? s : null;
};
/** Records the request and throws away the typed details. */
export const markSent = (email: string) => {
  write(SENT, { email, at: Date.now() });
  try {
    localStorage.removeItem(DRAFT);
  } catch {
    /* ignore */
  }
};
