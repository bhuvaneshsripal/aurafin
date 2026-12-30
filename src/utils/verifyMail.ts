import { sendEmailVerification, type User } from 'firebase/auth';

/** Sends Aurafin's styled verification mail. If the server can't, Firebase's own plain mail is sent
 *  instead, so a new account is never left without a link. */
export async function sendVerificationMail(user: User): Promise<void> {
  try {
    const token = await user.getIdToken();
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 10_000);
    try {
      const res = await fetch('/api/push/test?verify=send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      if (((await res.json()) as { ok?: boolean }).ok) return;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // Offline server, local dev, bad response: fall through to Firebase.
  }
  await sendEmailVerification(user);
}
