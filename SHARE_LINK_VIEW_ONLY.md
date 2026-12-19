# Share link = the real app, view only

Opening `/share/<token>` now shows the **same app** (sidebar, top bar, Overview, Wealth with all its
tabs, Performance, Money) with the same styling, drawn from the owner's shared copy. Nothing can be
added, edited, deleted or saved.

## How it works
- `src/utils/shareLink.ts` – the owner's app writes a **v2 copy** (full records + the live prices at that
  moment) to `shares/{token}`. Private fields are removed first: notes, card last-4, folio, UAN, PPF
  account no./nominee, property registration no./tenant/co-owners, transaction notes.
  Never included: PIN, security answers, basic details, financial profile, watchlist.
- `src/App.tsx` – `ViewerApp` loads the copy, fills the app's own stores (`src/viewer/hydrate.ts`) and
  mounts the real `AppShell` under the router basename `/share/<token>`. No sign-in, no sync hooks.
- `src/utils/viewOnlyBoot.ts` – on a share page, browser storage is swapped for an in-memory copy, so
  opening your own link never reads or changes your saved profile, prices or session (only the
  light/dark choice is kept).
- The page looks **identical** to the owner's app: Add, Search, Notifications, Settings, Feedback, Tutorial,
  Log out, Valuation, Import, edit/delete buttons and so on are all visible. Tapping one that a share
  link cannot use shows a toast: "<name> is not available in view mode" (`utils/viewOnlyNotice.ts`).
  Top-bar Search / Add / Bell are look-alikes (`components/ViewOnlyStubs.tsx`); links to screens outside
  Overview / Wealth / Performance / Money are caught by the guard (or by `ViewOnlyBlockedRoute` in App.tsx
  if reached by a button or the address bar).
- Read-only is enforced three ways: `components/ViewOnlyGuard.tsx` stops every Add / Edit /
  Delete / Sell / Buy / Import / Dividend control and per-row action menu and answers with the notice; every write helper in
  `hooks/useFirestoreSync.ts` refuses to run (`isViewOnly()`); Firestore rules only let the owner write.
- Old links (v1 summary copy) keep working with the simple page until the owner's app is opened once –
  it then upgrades the link's copy automatically (same link, no need to re-create it).

## After deploying
Open the app once while signed in (Settings > Shared access must be ON). Within about a minute the app
refreshes the shared copy to v2, and the same link then shows the full app UI. No Firestore rules change
is needed.

## Indices, refresh and notices on share links
- The index strip and the **All Indices** page (`/indices`) are open on share links. They fetch public market
  data only, and refresh every second while the page is visible (market open or not).
- The "View only" bar has a **Refresh** button: it reloads the shared copy from the server and fetches the
  index levels right away.
- "Not available in view mode" notices appear at the **bottom** of the screen (above the nav bar).


## Pages open on a share link
Overview, Wealth (all tabs), Performance, Money, **Essentials, Aura Today, Valuation, stock pages, High volume, Swing scan, Calculators**, All indices. Settings, Import, Watchlist, Feedback, Tutorial and What's new stay closed (they show "not available in view mode"). Essentials needs the owner's age / income / expenses, so the shared copy now includes the financial profile (`financialProfile` in the v2 payload). Old links pick it up once the owner's app is opened and refreshes the copy.
