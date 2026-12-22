import { Link } from 'react-router-dom';
import type { Asset } from '../types';
import { stockAlertUrl } from '../utils/alertLinks';
import { soldLookup } from '../utils/sinceSold';

/** A holding's name that opens its stock page; plain text when it has no listed symbol. */
export default function StockNameLink({ asset }: { asset: Asset }) {
  const lookup = asset.symbol ? soldLookup(asset) : null;
  if (!lookup) return <>{asset.name}</>;
  const market = asset.market ?? lookup.market ?? 'IN';
  return (
    <Link to={stockAlertUrl(asset.symbol!, market === 'US' ? 'US' : 'IN', asset.name)} className="rounded-sm hover:text-primary-ink hover:underline">
      {asset.name}
    </Link>
  );
}
