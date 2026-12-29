import { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, UploadCloud } from 'lucide-react';
import Modal from '../Modal';
import BrokerLogo from '../BrokerLogo';
import { useAssetsStore } from '../../store/assetsStore';
import { useAuthStore } from '../../store/authStore';
import { useHouseholdProfilesStore } from '../../store/householdProfilesStore';
import { bulkUpsertDocs } from '../../hooks/useFirestoreSync';
import { parseRealizedFile, planRealizedImport, type RealizedTrade } from '../../utils/realizedImport';
import { exportToXlsx } from '../../utils/exportCsv';
import { SPREADSHEET_ACCEPT } from '../../utils/pendingImportFile';
import { formatCurrency } from '../../utils/privateFormat';
import { formatDate } from '../../utils/date';
import { chip } from './styles';

const BROKERS = [
  {
    key: 'zerodha', name: 'Zerodha', initial: 'Z', color: '#387ed1',
    steps: ['Log in to console.zerodha.com (or tap your profile in the Kite app)', 'Open Reports, then Tax P&L', 'Choose the financial year and quarter range, then click the arrow', 'Click Download'],
  },
  {
    key: 'groww', name: 'Groww', initial: 'G', color: '#00d09c',
    steps: ['Open your profile, then Reports', 'Under Tax, choose Stocks - Capital gain', 'Select the financial year and click View', 'Download it as Excel, if offered'],
  },
  {
    key: 'upstox', name: 'Upstox', initial: 'U', color: '#5e2b97',
    steps: ['Log in at account.upstox.com', 'Open Reports, then Profit & Loss', 'Select the Realised tab, the segment (Equity) and the date range', 'Click Get Reports and download it'],
  },
  {
    key: 'angelone', name: 'Angel One', initial: 'A', color: '#e64a19',
    steps: ['In the Angel One app, open Account', 'Open Profit and Loss', 'Tap download and choose the Detailed Tax P&L statement', 'Select the date range and download'],
  },
  {
    key: 'icici', name: 'ICICI Direct', initial: 'I', color: '#e2711d',
    steps: ['Log in to ICICI Direct', 'Under Portfolio, select Equity', 'Choose the financial year and frequency, then View', 'Press Download'],
  },
  {
    key: 'kuvera', name: 'Kuvera', initial: 'K', color: '#7c3aed',
    steps: ['Log in to kuvera.in and open Reports', 'Choose the capital gains report and the financial year', 'Download it as Excel, if offered'],
  },
  {
    key: 'other', name: 'Other', initial: '+', color: '#64748b',
    steps: ['Download your P&L or capital gains report as Excel or CSV', 'If it will not import, fill in the template below instead'],
  },
];

const TEMPLATE = [
  { 'Stock Name': 'Infosys Ltd', Symbol: 'INFY', ISIN: 'INE009A01021', Quantity: 10, 'Buy Date': '05-04-2026', 'Buy Value': 14000, 'Sell Date': '20-08-2026', 'Sell Value': 15500, 'Realized P&L': 1500 },
];

export default function RealizedImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const profileId = useHouseholdProfilesStore((s) => s.activeProfileId) || undefined;
  const [broker, setBroker] = useState(BROKERS[0]);
  const [trades, setTrades] = useState<RealizedTrade[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const plan = useMemo(() => (trades ? planRealizedImport(trades, assets, profileId) : null), [trades, assets, profileId]);
  const total = trades?.reduce((s, t) => s + t.pnl, 0) ?? 0;

  const close = () => {
    setTrades(null);
    setError('');
    setDone(null);
    onClose();
  };

  const read = async (file?: File) => {
    if (!file) return;
    setError('');
    setDone(null);
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) return setError('Please choose a .csv, .xlsx or .xls file.');
    if (file.size > 10 * 1024 * 1024) return setError('That file is over 10 MB. Export a shorter period.');
    setBusy(true);
    try {
      const found = await parseRealizedFile(file);
      if (found.length === 0) setError('No sold trades found. Upload a P&L or capital gains report (not a holdings statement).');
      else setTrades(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const save = async () => {
    if (!user || !plan || plan.assets.length === 0) return;
    setBusy(true);
    try {
      await bulkUpsertDocs(user, 'assets', plan.assets);
      plan.assets.forEach((a) => useAssetsStore.getState().addOrUpdate(a));
      setDone(plan.added);
      setTrades(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Import realized P&L" widthClassName="max-w-xl">
      <div className="space-y-4">
        {error && (
          <p className="flex items-start gap-2 text-[13px] text-negative">
            <AlertCircle size={16} className="shrink-0" /> {error}
          </p>
        )}
        {done !== null && (
          <p className="flex items-center gap-2 text-[13px] text-positive">
            <CheckCircle2 size={16} /> Imported {done} sold trade{done === 1 ? '' : 's'}.
          </p>
        )}

        {!trades ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BROKERS.map((b) => (
                <button key={b.key} type="button" onClick={() => setBroker(b)} aria-pressed={broker.key === b.key} className={`${chip(broker.key === b.key)} !h-11 gap-2`}>
                  <BrokerLogo brokerKey={b.key} initial={b.initial} color={b.color} />
                  <span className="truncate">{b.name}</span>
                </button>
              ))}
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[13px] text-muted">
              {[...broker.steps, 'Upload the file below'].map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void read(e.dataTransfer.files?.[0]);
              }}
              disabled={busy}
              className="w-full rounded-2xl border-2 border-dashed border-line hover:border-brand-400 p-8 flex flex-col items-center gap-2 text-[13px] text-ink"
            >
              <UploadCloud size={30} className="text-positive" />
              {busy ? 'Reading…' : 'Drop your P&L report here, or click to browse'}
              <span className="text-xs text-muted">.csv, .xlsx, .xls</span>
            </button>
            <input ref={input} type="file" accept={SPREADSHEET_ACCEPT} className="hidden" onChange={(e) => void read(e.target.files?.[0])} />
            <button type="button" onClick={() => exportToXlsx('aurafin-realized-pnl-template', TEMPLATE, 'Realized')} className="flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
              <Download size={13} /> Download template
            </button>
          </>
        ) : (
          <>
            <p className="text-[13px] text-muted">
              {trades.length} sold trade{trades.length === 1 ? '' : 's'} · net{' '}
              <strong className={`font-numeric ${total < 0 ? 'text-negative' : 'text-positive'}`}>{formatCurrency(total, 'INR')}</strong>
              {plan && plan.skipped > 0 && ` · ${plan.skipped} already recorded, will be skipped`}
            </p>
            <ul className="max-h-72 overflow-y-auto divide-y divide-line-soft">
              {trades.slice(0, 200).map((t, i) => (
                <li key={i} className="flex justify-between gap-3 py-2 text-[13px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{t.name}</span>
                    <span className="text-xs text-muted">
                      {+t.qty.toFixed(4)} sold{t.sellDate ? ` · ${formatDate(t.sellDate)}` : ''}
                    </span>
                  </span>
                  <span className={`shrink-0 font-numeric font-semibold ${t.pnl < 0 ? 'text-negative' : 'text-positive'}`}>{formatCurrency(t.pnl, 'INR')}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">
              Compare the net figure with your broker’s report. Brokerage and taxes listed separately are not subtracted, and F&amp;O trades are left out. Your current holdings do not change.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setTrades(null)} className="h-11 px-4 rounded-xl border border-line text-sm font-semibold text-ink">
                Back
              </button>
              <button type="button" onClick={save} disabled={busy || !plan?.added} className="flex-1 h-11 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-semibold">
                {busy ? 'Saving…' : plan?.added ? `Import ${plan.added} trade${plan.added === 1 ? '' : 's'}` : 'Nothing new to import'}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
