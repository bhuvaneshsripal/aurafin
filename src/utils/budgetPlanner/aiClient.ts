import { auth } from '../../firebase/config';
import type { Option, Question } from './types';

export type AiFailure = 'no_ai_key' | 'server_not_configured' | 'login' | 'rate_limited' | 'timeout' | 'ai_error' | 'ai_key_invalid' | 'ai_model' | 'ai_busy' | 'bad_output' | 'network';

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
      return 'AI is not switched on yet: the server has no ANTHROPIC_API_KEY. Add it in Vercel (Settings > Environment Variables), redeploy, then tap Try again. I used the built-in planner for now.';
    case 'server_not_configured':
      return 'AI is not switched on yet: the server is missing FIREBASE_SERVICE_ACCOUNT in Vercel. Add it, redeploy, then tap Try again. I used the built-in planner for now.';
    case 'ai_key_invalid':
      return 'The AI key on the server was rejected. Check ANTHROPIC_API_KEY in Vercel (no spaces, active key with credit), redeploy, then tap Try again. I used the built-in planner for now.';
    case 'ai_model':
      return 'The AI model name on the server was not accepted. Remove ANTHROPIC_MODEL in Vercel (or set it to claude-sonnet-5-5), redeploy, then tap Try again. I used the built-in planner for now.';
    case 'ai_busy':
      return 'The AI service is busy right now, so I used the built-in planner. Tap Try again in a minute.';
    case 'rate_limited':
      return 'You have used the AI planner a lot in the last hour, so I used the built-in planner this time.';
    case 'login':
      return 'Please sign in again to use the AI planner. I used the built-in planner for now.';
    default:
      return 'The AI could not be reached, so I used the built-in planner. You can try again from the results screen.';
  }
}
