/**
 * Downloads the account's remote (Google) profile photo as soon as we know its
 * address, so it is already there when the first screen that shows it opens.
 */
const loads = new Map<string, HTMLImageElement>();
// Addresses with no Gravatar picture: not asked again until the app is reopened.
const missing = new Set<string>();

export function preloadPhoto(url: string | null | undefined): HTMLImageElement | null {
  if (!url || missing.has(url) || typeof Image === 'undefined') return null;
  let img = loads.get(url);
  if (!img) {
    img = new Image();
    // Must match the <img> tags that show it, so the browser reuses this download.
    img.referrerPolicy = 'no-referrer';
    img.fetchPriority = 'high';
    // A failed download is forgotten, so the next screen tries again.
    img.addEventListener(
      'error',
      () => {
        loads.delete(url);
        if (url.startsWith('https://www.gravatar.com/')) missing.add(url);
      },
      { once: true }
    );
    img.src = url;
    loads.set(url, img);
  }
  return img;
}
