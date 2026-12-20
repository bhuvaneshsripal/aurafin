import { auth } from '../../firebase/config';
import type { Option, Question } from './types';

export type AiFailure = 'no_ai_key' | 'server_not_configured' | 'login' | 'rate_limited' | 'timeout' | 'ai_error' | 'ai_key_invalid' | 'ai_model' | 'ai_busy' | 'bad_output' | 'network';

async function call<T>(mode: 'questions' | 'plan', payload: unknown, timeoutMs = 58_000): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure; detail?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, reason: 'login' };
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch('/api/budget/ai', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode, payload }),
    }).finally(() => window.clearTimeout(timer));
    const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: AiFailure; detail?: string } & Record<string, unknown> | null;
    if (!json?.ok) return { ok: false, reason: json?.reason ?? 'ai_error', detail: json ? json.detail : `Server answered HTTP ${res.status}` };
    return { ok: true, data: json as T };
  } catch (e) {
    return { ok: false, reason: (e as Error)?.name === 'AbortError' ? 'timeout' : 'network', detail: (e as Error)?.name === 'AbortError' ? 'the server did not reply' : (e as Error)?.message };
  }
}

interface RawQuestion { id: string; text: string; type: 'amount' | 'single' | 'yesno' | 'text'; options?: Option[]; help?: string; suffix?: string }

export async function fetchAiQuestions(payload: unknown) {
  const r = await call<{ questions: RawQuestion[] }>('questions', payload, 30_000);
  if (!r.ok) return r;
  const questions: Question[] = r.data.questions.map((q) => ({
    id: q.id,
    section: 'style',
    text: q.text,
    help: q.help,
    type: q.type,
    options: q.options,
    suffix: q.suffix,
    ai: true,
  }));
  return { ok: true as const, questions };
}

export async function fetchAiPlan(payload: unknown) {
  const r = await call<{ plan: unknown }>('plan', payload);
  return r.ok ? { ok: true as const, plan: r.data.plan } : r;
}

export function failureText(reason: AiFailure, detail?: string): string {
  const more = detail ? ` (${detail})` : '';
  switch (reason) {
    case 'no_ai_key':
      return 'AI is not switched on yet: the server has no GEMINI_API_KEY. Add it in Vercel (Settings > Environment Variables), redeploy, then tap Try again. I used the built-in planner for now.';
    case 'server_not_configured':
      return 'AI is not switched on yet: the server is missing FIREBASE_SERVICE_ACCOUNT in Vercel. Add it, redeploy, then tap Try again. I used the built-in planner for now.';
    case 'ai_key_invalid':
      return 'The AI key on the server was rejected. Check GEMINI_API_KEY in Vercel (no spaces, active key), redeploy, then tap Try again. I used the built-in planner for now.';
    case 'ai_model':
      return 'The AI model name on the server was not accepted. Remove GEMINI_MODEL in Vercel, redeploy, then tap Try again. I used the built-in planner for now.' + more;
    case 'timeout':
      return `The AI took too long to answer, so I used the built-in planner${more}. Tap Try again.`;
    case 'bad_output':
      return `The AI sent a reply I could not read, so I used the built-in planner${more}. Tap Try again.`;
    case 'ai_busy':
      return `The AI service is busy right now, so I used the built-in planner${more}. Tap Try again in a minute.`;
    case 'rate_limited':
      return 'You have used the AI planner a lot in the last hour, so I used the built-in planner this time.';
    case 'login':
      return 'Please sign in again to use the AI planner. I used the built-in planner for now.';
    default:
      return `The AI could not be reached, so I used the built-in planner${more}. You can try again from the results screen.`;
  }
}
