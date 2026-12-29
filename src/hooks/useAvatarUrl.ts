import { useEffect, useState } from 'react';
import { preloadPhoto } from '../utils/preloadPhoto';
import { gravatarUrl } from '../utils/gravatar';
import { useAuthStore } from '../store/authStore';
import { useAvatarStore } from '../store/avatarStore';
import { useBasicDetailsStore } from '../store/basicDetailsStore';
import { getDemoAvatar, type AvatarGender } from '../utils/demoAvatar';

/**
 * The gender saved in Settings > Basic details, used to pick the demo avatar.
 * Undefined until it has been set, in which case demo users get the male avatar.
 */
export function useUserGender(): AvatarGender | undefined {
  return useBasicDetailsStore((s) => s.details.gender);
}

/** True once the remote photo has downloaded and can be painted at once. */
function usePhotoReady(url: string | null): boolean {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const img = preloadPhoto(url);
  const cached = !!img && img.complete && img.naturalWidth > 0;

  useEffect(() => {
    if (!img || !url || cached) return;
    const done = () => setLoadedUrl(url);
    img.addEventListener('load', done);
    return () => img.removeEventListener('load', done);
  }, [img, url, cached]);

  return cached || (!!url && loadedUrl === url);
}

/** The Gravatar address for an account that has no photo of its own. */
function useGravatar(email: string | null): string | null {
  const [found, setFound] = useState<{ email: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!email) return;
    let live = true;
    void gravatarUrl(email).then((url) => live && setFound({ email, url }));
    return () => {
      live = false;
    };
  }, [email]);
  // Never show the previous account's picture while the new one is being worked out.
  return email && found?.email === email ? found.url : null;
}

/**
 * The picture to show for the signed-in account, in priority order:
 *   1. a photo the user uploaded in Settings,
 *   2. their Google photo (null until it has downloaded, so the initial shows
 *      straight away instead of an empty circle),
 *   3. email/password accounts: the Gravatar picture linked to the address,
 *   4. demo accounts only: an illustrated avatar that follows their gender,
 *   5. null, so the caller shows the initial instead.
 *
 * Every place that shows the account picture should use this.
 */
export function useAvatarUrl(): string | null {
  const user = useAuthStore((s) => s.user);
  const uploaded = useAvatarStore((s) => s.dataUrl);
  const gender = useUserGender();

  const gravatar = useGravatar(!uploaded && !user?.photoURL ? (user?.email ?? null) : null);
  const remote = uploaded ? null : (user?.photoURL ?? gravatar);
  const remoteReady = usePhotoReady(remote);

  if (uploaded) return uploaded;
  if (remote) return remoteReady ? remote : null;
  // A demo account is an anonymous (guest) Firebase user.
  if ((user as { isAnonymous?: boolean } | null)?.isAnonymous === true) return getDemoAvatar(gender);
  return null;
}
