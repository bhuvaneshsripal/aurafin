/**
 * Access password asked every single time someone taps Sign up or
 * Try demo. Nothing is remembered: going back and trying again asks again.
 *
 * The password is not in this app. It is sent over HTTPS to the server, which
 * compares it with a salted hash (api/_lib/accessGate.js).
 *
 * This guards the screens of this site. It does not stop someone calling
 * Firebase Auth directly; that has to be controlled in Firebase itself.
 */
export async function checkAccessPassword(password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/push/test?gate=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (res.ok && json?.ok === true) return { ok: true };
    return { ok: false, error: json?.error ?? 'Could not check the password.' };
  } catch {
    return { ok: false, error: 'Could not check the password. Check your connection.' };
  }
}
