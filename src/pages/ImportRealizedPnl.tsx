import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChevronDown, Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import BrokerLogo from '../components/BrokerLogo';
import LinkedText from '../components/LinkedText';
import CompanyLogo from '../components/CompanyLogo';
import { useAssetsStore } from '../store/assetsStore';
import { useAuthStore } from '../store/authStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { bulkUpsertDocs } from '../hooks/useFirestoreSync';
import { parseRealizedFile, planRealizedImport, stockKey, type RealizedTrade } from '../utils/realizedImport';
import { exportToXlsx } from '../utils/exportCsv';
import { SPREADSHEET_ACCEPT } from '../utils/pendingImportFile';
import { formatCurrency } from '../utils/privateFormat';
import { PageHeader } from '../components/ui';

const BROKERS = [
  {
    key: 'zerodha', name: 'Zerodha', initial: 'Z', color: '#387ed1',
    steps: ['Log in to console.zerodha.com (or tap your profile in the Kite app)', 'Open Reports, then Tax P&L (not the plain P&L report, which may have no dates)', 'Select the current financial year and all quarters (Q1 to Q4), for profit or loss up to today', 'Click the blue arrow (→) button to load the report', 'Download the Excel (.xlsx) report for all segments. Its Tradewise Exits sheet has Entry Date (buy) and Exit Date (sell)'],
  },
  {
    key: 'groww', name: 'Groww', initial: 'G', color: '#00d09c',
    steps: ['Log in at groww.in or open the app, then tap your profile and Reports', 'Choose the Capital Gains report for Stocks (download Mutual Funds separately)', 'Select the current financial year (1 April to today)', 'Download it as Excel (.xlsx), not PDF'],
  },
  {
    key: 'upstox', name: 'Upstox', initial: 'U', color: '#5e2b97',
    steps: ['Log in at account.upstox.com', 'Open Reports, then Tax P&L (on some screens: Profit & Loss, then the Tax tab)', 'Select the current financial year (1 April to today)', 'Download the Excel report'],
  },
  {
    key: 'angelone', name: 'Angel One', initial: 'A', color: '#e64a19',
    steps: ['In the Angel One app, open Account, then Profit and Loss', 'Set the dates from 1 April to today', 'Tap download and choose the Detailed Tax P&L statement', 'Save it as Excel, not PDF'],
  },
  {
    key: 'icici', name: 'ICICI Direct', initial: 'I', color: '#e2711d',
    steps: ['Log in at icicidirect.com and open Portfolio', 'Under Statements for Income Tax Return Filing, click Equity Capital Gain', 'Choose Trade-wise view (not Scrip-wise), then the current financial year and period up to today', 'Click View, then View Details, then Download as Excel'],
  },
  {
    key: 'kuvera', name: 'Kuvera', initial: 'K', color: '#7c3aed',
    steps: ['Log in at kuvera.in and open Reports', 'Choose the Capital Gains report (mutual funds)', 'Select the current financial year (1 April to today)', 'Click Download and pick Excel, not PDF'],
  },
  {
    key: 'other', name: 'Other', initial: '+', color: '#64748b',
    steps: ['Download a trade-wise capital gains or Tax P&L report from 1 April to today, as Excel or CSV', 'Check that it has both a buy date and a sell date for every sale', 'If it will not import, fill in the template below (it has Buy Date and Sell Date columns)'],
  },
];

const TEMPLATE = [
  { 'Stock Name': 'Infosys Ltd', Symbol: 'INFY', ISIN: 'INE009A01021', Quantity: 10, 'Buy Date': '05-04-2026', 'Buy Value': 14000, 'Sell Date': '20-08-2026', 'Sell Value': 15500, 'Realized P&L': 1500 },
];

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatCurrency(Math.abs(v), 'INR')}`;
const tone = (v: number) => (v < 0 ? 'text-negative' : v > 0 ? 'text-positive' : 'text-ink');
const day = (iso?: string) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No date';
const qtyText = (n: number) => (+n.toFixed(4)).toLocaleString('en-IN');

const todayIso = () => new Date().toLocaleDateString('en-CA');

function DateInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="date"
      aria-label={label}
      value={value}
      max={todayIso()}
      onChange={(e) => onChange(e.target.value <= todayIso() ? e.target.value : '')}
      className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-ink dark:[color-scheme:dark]"
    />
  );
}

/** One row per stock; tap it to see the separate trades. */
function StockRow({
  trades,
  boughtDate,
  soldDate,
  onBoughtDate,
  onSoldDate,
}: {
  trades: RealizedTrade[];
  boughtDate: string;
  soldDate: string;
  onBoughtDate: (v: string) => void;
  onSoldDate: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const first = trades[0];
  const noBuy = trades.some((t) => !t.buyDate);
  const noSell = trades.some((t) => !t.sellDate);
  const dates = (t: RealizedTrade) => `Bought ${day(t.buyDate || boughtDate)} · Sold ${day(t.sellDate || soldDate)}`;
  const pnl = trades.reduce((n, t) => n + t.pnl, 0);
  const qty = trades.reduce((n, t) => n + t.qty, 0);
  return (
    <li className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left">
        <CompanyLogo symbol={first.symbol ?? first.name} name={first.name} market="IN" isin={first.isin} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{first.name}</span>
          <span className="block text-xs text-muted">
            {qtyText(qty)} sold · {trades.length === 1 ? dates(first) : `${trades.length} trades`}
          </span>
        </span>
        <span className={`shrink-0 font-numeric text-sm font-semibold ${tone(pnl)}`}>{signed(pnl)}</span>
        <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {first.summaryQty !== undefined && (
        <p className="border-t border-line-soft px-3 py-2 text-xs text-negative">
          The file’s summary shows {qtyText(first.summaryQty)} sold, but its dated rows show {qtyText(qty)}. Check this stock against your broker.
        </p>
      )}
      {(noBuy || noSell) && (
        <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 border-t border-line-soft px-3 py-2 text-xs text-muted">
          {noBuy && (
            <label className="flex items-center gap-2">
              Bought
              <DateInput value={boughtDate} onChange={onBoughtDate} label={`Bought date of ${first.name}`} />
            </label>
          )}
          {noSell && (
            <label className="flex items-center gap-2">
              Sold
              <DateInput value={soldDate} onChange={onSoldDate} label={`Sold date of ${first.name}`} />
            </label>
          )}
        </div>
      )}
      {open && (
        <ul className="border-t border-line-soft px-3 py-1">
          {trades.map((t, i) => (
            <li key={i} className="flex justify-between gap-3 py-1.5 text-xs">
              <span className="text-muted">
                {dates(t)} · {qtyText(t.qty)} sold
              </span>
              <span className={`font-numeric font-medium ${tone(t.pnl)}`}>{signed(t.pnl)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default function ImportRealizedPnl() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const profileId = useHouseholdProfilesStore((s) => s.activeProfileId) || undefined;
  const [broker, setBroker] = useState(BROKERS[0]);
  const [trades, setTrades] = useState<RealizedTrade[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const [fileName, setFileName] = useState('');
  const [view, setView] = useState<'new' | 'old'>('new');
  const [soldDates, setSoldDates] = useState<Record<string, string>>({});
  const [allDate, setAllDate] = useState('');
  const [boughtDates, setBoughtDates] = useState<Record<string, string>>({});
  const [allBought, setAllBought] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const plan = useMemo(() => (trades ? planRealizedImport(trades, assets, profileId, soldDates, boughtDates) : null), [trades, assets, profileId, soldDates, boughtDates]);
  const undated = trades?.filter((t) => !t.buyDate || !t.sellDate) ?? [];
  const fill = (v: string) => Object.fromEntries(undated.map((t) => [stockKey(t), v]));
  const wrongOrder = !!trades?.some((t) => {
    const bought = t.buyDate || boughtDates[stockKey(t)];
    const sold = t.sellDate || soldDates[stockKey(t)];
    return !!bought && !!sold && bought > sold;
  });
  // Totals and list show what the chosen tab holds, so "New" matches what will be saved.
  const shown = trades && plan ? trades.filter((t) => plan.fresh.has(t) === (view === 'new')) : [];
  const total = shown.reduce((n, t) => n + t.pnl, 0);
  const profit = shown.reduce((n, t) => n + Math.max(0, t.pnl), 0);
  const stocks = [...shown.reduce((m, t) => {
    const k = stockKey(t);
    return m.set(k, [...(m.get(k) ?? []), t]);
  }, new Map<string, RealizedTrade[]>())];

  const read = async (file?: File) => {
    if (!file) return;
    setError('');
    setDone(null);
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) return setError('Please choose a .csv, .xlsx or .xls file.');
    if (file.size > 10 * 1024 * 1024) return setError('That file is over 10 MB. Export a shorter period.');
    setBusy(true);
    setFileName(file.name);
    try {
      const found = await parseRealizedFile(file);
      if (found.length === 0) setError('No sold trades found. Upload a P&L or capital gains report (not a holdings statement).');
      else {
        setView('new');
        setSoldDates({});
        setAllDate('');
        setBoughtDates({});
        setAllBought('');
        setTrades(found);
      }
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
    <div className="space-y-5">
      <PageHeader title="Import realized P&L" onBack={() => navigate('/wealth/performance')} backLabel="Performance" />

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-negative-soft px-3 py-2.5 text-[13px] text-negative">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {done !== null ? (
        <div role="status" className="bg-surface rounded-2xl border border-brand-200 dark:border-brand-700 p-8 text-center">
          <CheckCircle2 className="text-positive mx-auto mb-3" size={36} />
          <p className="text-sm font-medium text-ink">Imported {done} sold trade{done === 1 ? '' : 's'}.</p>
          <div className="mt-5 flex flex-col sm:flex-row justify-center gap-2">
            <Link to="/wealth/performance" className="inline-flex items-center justify-center h-11 px-5 text-sm font-semibold rounded-xl bg-brand-600 hover:bg-brand-700 text-white">
              View performance
            </Link>
            <button type="button" onClick={() => setDone(null)} className="h-11 px-5 text-sm font-semibold rounded-xl border border-line text-ink hover:bg-surface-hover">
              Import another file
            </button>
          </div>
        </div>
      ) : !trades ? (
        <>
          <div className="bg-surface rounded-2xl border border-line p-6 space-y-4">
            <h3 className="font-semibold text-ink">Select Broker</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {BROKERS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setBroker(b)}
                  aria-pressed={broker.key === b.key}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${
                    broker.key === b.key
                      ? 'border-brand-500 dark:border-brand-600 bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300'
                      : 'border-line text-ink-2 hover:border-brand-300 dark:hover:border-brand-600'
                  }`}
                >
                  <BrokerLogo brokerKey={b.key} initial={b.initial} color={b.color} />
                  <span className="truncate">{b.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-surface rounded-2xl border border-line p-6 space-y-4">
            <h3 className="font-semibold text-ink">How to Export from {broker.name}</h3>
            <ol className="space-y-2.5">
              {[...broker.steps, 'Upload the file below'].map((step, i) => (
                <li key={step} className="flex gap-3 text-[13px] text-ink-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 dark:bg-brand-900/30 text-[11px] font-semibold text-brand-700 dark:text-brand-300">
                    {i + 1}
                  </span>
                  <span className="min-w-0"><LinkedText text={step} /></span>
                </li>
              ))}
            </ol>
          </div>

            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void read(e.dataTransfer.files?.[0]);
              }}
              disabled={busy}
              className="w-full rounded-2xl border-2 border-dashed bg-surface border-slate-300 dark:border-slate-600 hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-900/20 p-12 flex flex-col items-center gap-1.5 transition-colors"
            >
              <UploadCloud size={36} className="text-positive" />
              <span className="text-sm font-semibold text-ink">{busy ? 'Reading…' : 'Choose your P&L report'}</span>
              <span className="text-xs text-muted">Excel or CSV, up to 10 MB</span>
            </button>
            <input ref={input} type="file" accept={SPREADSHEET_ACCEPT} className="hidden" onChange={(e) => void read(e.target.files?.[0])} />
            <button type="button" onClick={() => exportToXlsx('aurafin-realized-pnl-template', TEMPLATE, 'Realized')} className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
              <Download size={13} /> Download template
            </button>
        </>
      ) : (
        <div className="space-y-4">
          <div className="bg-surface rounded-2xl border border-line p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
                <FileSpreadsheet size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{fileName}</p>
                <p className="text-xs text-muted">{plan?.added ?? 0} of {trades.length} trades ready</p>
              </div>
              <button type="button" onClick={() => setTrades(null)} className="h-10 px-3 rounded-lg border border-line text-xs font-medium text-muted hover:text-ink hover:bg-surface-hover">
                Cancel
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line-soft pt-3">
              {[
                ['Profit', profit],
                ['Loss', total - profit],
                [view === 'new' ? 'Net P&L to be added' : 'Net P&L already added', total],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className={`mt-0.5 [overflow-wrap:anywhere] text-[15px] font-semibold tabular-nums ${tone(Number(value))}`}>{signed(Number(value))}</dd>
                </div>
              ))}
            </dl>
          </div>
            {view === 'new' && undated.length > 0 && (
              <div className="rounded-2xl border border-line bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">This file is missing dates for {undated.length === trades.length ? 'its trades' : `${undated.length} trades`}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Upload a trade-wise report to get the real dates, or set them here. A date here fills every stock; change any that differ. Left blank, they are saved without a date.
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted">
                  <label className="flex items-center gap-2">
                    Bought
                    <DateInput
                      value={allBought}
                      onChange={(v) => {
                        setAllBought(v);
                        setBoughtDates(fill(v));
                      }}
                      label="Bought date for all stocks"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Sold
                    <DateInput
                      value={allDate}
                      onChange={(v) => {
                        setAllDate(v);
                        setSoldDates(fill(v));
                      }}
                      label="Sold date for all stocks"
                    />
                  </label>
                </div>
              </div>
            )}
            {!!plan?.skipped && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-hover p-1 sm:max-w-sm">
                {(
                  [
                    ['new', `New (${plan.added})`],
                    ['old', `Already added (${plan.skipped})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setView(key)}
                    aria-pressed={view === key}
                    className={`h-8 rounded-lg text-xs font-semibold ${view === key ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {stocks.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">Every trade in this file is already added.</p>
            ) : (
              <ul className="space-y-2">
                {stocks.map(([key, list]) => (
                  <StockRow
                    key={`${view}-${key}`}
                    trades={list}
                    boughtDate={boughtDates[key] ?? ''}
                    onBoughtDate={(v) => setBoughtDates((d) => ({ ...d, [key]: v }))}
                    soldDate={soldDates[key] ?? ''}
                    onSoldDate={(v) => setSoldDates((d) => ({ ...d, [key]: v }))}
                  />
                ))}
              </ul>
            )}
          <p className="text-xs text-muted px-1">
            Check this against your broker’s report. Brokerage, taxes and F&amp;O are not included. Your holdings do not change.
          </p>

          {wrongOrder && (
            <p role="alert" className="rounded-xl bg-negative-soft px-3 py-2.5 text-[13px] text-negative">
              A bought date is after its sold date. Correct it to import.
            </p>
          )}

          <div className="sticky bottom-28 md:bottom-4 z-20">
            <button type="button" onClick={save} disabled={busy || !plan?.added || wrongOrder} className="w-full h-14 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold shadow-lg">
              {busy ? 'Saving…' : plan?.added ? `Import ${plan.added} trade${plan.added === 1 ? '' : 's'}` : 'Nothing new to import'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
