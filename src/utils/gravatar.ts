/**
 * Email/password accounts have no photo of their own. Gravatar holds the picture many people
 * have linked to their address; `d=404` makes it fail cleanly when there is none, so the
 * initial stays. Only a SHA-256 hash of the address is sent.
 */
export async function gravatarUrl(email: string): Promise<string | null> {
  const value = email.trim().toLowerCase();
  if (!value || !globalThis.crypto?.subtle) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  return `https://www.gravatar.com/avatar/${hash}?s=192&d=404`;
}
