import { useEffect } from 'react';
import { useAssetsStore } from '../store/assetsStore';
import { useAlertsStore } from '../store/alertsStore';
import { getIstDateInfo } from '../utils/marketHours';
import { isAllotmentDue } from '../utils/ipoActions';
import { showSystemNotification } from './useMarketAlerts';

/**
 * On a pending IPO's allotment date (and any day after, until it is answered) adds one entry to the
 * notification bell: "Did you get shares?" with Allotted / Not allotted buttons, and a phone/desktop
 * pop-up when notifications are allowed. Each IPO is announced once.
 */
export function useIpoAllotmentAlerts() {
  const assets = useAssetsStore((s) => s.assets);
  const addAlert = useAlertsStore((s) => s.add);
  const markFired = useAlertsStore((s) => s.markFired);

  useEffect(() => {
    const today = getIstDateInfo().dateKey;
    for (const a of assets) {
      if (!isAllotmentDue(a, today)) continue;
      const allot = a.ipo!.allotmentDate!.slice(0, 10);
      const name = a.name || a.symbol || 'Your IPO';
      const title = `${name} allotment is out`;
      const body = 'Did you get shares? Tap Allotted or Not allotted to update your holdings.';
      addAlert({ id: `ipo-allot:${a.id}:${allot}`, kind: 'ipo', title, body, ipoAssetId: a.id });
      const st = useAlertsStore.getState();
      const key = `${today}:ipo:${a.id}`;
      if (st.enabled && !st.fired[key]) {
        markFired(key, today);
        void showSystemNotification(title, body, `ipo-allot:${a.id}`, '/wealth');
      }
    }
  }, [assets, addAlert, markFired]);
}
