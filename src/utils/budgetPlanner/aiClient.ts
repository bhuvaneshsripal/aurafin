import { auth } from '../../firebase/config';
import type { Option, Question } from './types';

export type AiFailure = 'no_ai_key' | 'server_not_configured' | 'login' | 'rate_limited' | 'timeout' | 'ai_error' | 'bad_output' | 'network';

async function call<T>(mode: 'questions' | 'plan', payload: unknown): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, reason: 'login' };
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 50_000);
    const res = await fetch('/api/budget/ai', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode, payload }),
    }).finally(() => window.clearTimeout(timer));
    const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: AiFailure } & Record<string, unknown> | null;
    if (!json?.ok) return { ok: false, reason: json?.reason ?? 'ai_error' };
    return { ok: true, data: json as T };
  } catch (e) {
    return { ok: false, reason: (e as Error)?.name === 'AbortError' ? 'timeout' : 'network' };
  }
}

interface RawQuestion { id: string; text: string; type: 'amount' | 'single' | 'yesno' | 'text'; options?: Option[]; help?: string; suffix?: string }

export async function fetchAiQuestions(payload: unknown) {
  const r = await call<{ questions: RawQuestion[] }>('questions', payload);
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

export function failureText(reason: AiFailure): string {
  switch (reason) {
    case 'no_ai_key':
    case 'server_not_configured':
      return 'AI is not switched on for this app yet, so I used the built-in planner. See BUDGET_AI_SETUP.md to turn it on.';
    case 'rate_limited':
      return 'You have used the AI planner a lot in the last hour, so I used the built-in planner this time.';
    case 'login':
      return 'Please sign in again to use the AI planner. I used the built-in planner for now.';
    default:
      return 'The AI could not be reached, so I used the built-in planner. You can try again from the results screen.';
  }
}
