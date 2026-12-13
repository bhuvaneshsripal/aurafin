import { useEffect, useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { bulkUpsertDocs } from '../hooks/useFirestoreSync';
import { parseSpreadsheetFile, rowsToAssets, type ParsedRow, type ParseOptions } from '../utils/importParser';
import { fetchLiveQuotes, type LiveQuoteDetail } from '../utils/marketPrices';
import { formatCurrency, formatPreciseCurrency, hideNumber } from '../utils/privateFormat';
import { ASSET_TAXONOMY } from '../utils/taxonomy';
import { withDefaultKnown } from '../utils/holdingKnown';
import { exportToCsv, exportToXlsx, IMPORT_TEMPLATE_ROWS } from '../utils/exportCsv';
import { takePendingImportFile } from '../utils/pendingImportFile';
import type { AssetClass } from '../types';
import BrokerLogo from '../components/BrokerLogo';
import CustomSelect from '../components/CustomSelect';
import { PageHeader, SegmentedControl } from '../components/ui';
import { confirmAction } from '../store/confirmStore';

// Flattened once for the row-level Asset Class picker below — each option
// carries its category name as `group` so CustomSelect renders the same
// section headers a native <optgroup> would have.
const ASSET_CLASS_OPTIONS = ASSET_TAXONOMY.flatMap((cat) =>
  cat.types.map((t) => ({ value: t.value, label: t.label, group: cat.label }))
);

interface Broker {
  key: string;
  name: string;
  initial: string;
  color: string;
  steps: { title: string; items: string[] }[];
}


const COLUMN_TIP =
  'Make sure the file has the stock/fund name or symbol, quantity, and average cost or invested value (current price/value is a bonus)';
const FALLBACK_TIP =
  "Can't find an export option? Download the sample on the Standard import tab, paste your holdings in, and upload that";

/** Broker-specific export steps. `web` and `app` are the menu paths; either may be omitted. */
function exportSteps(
  name: string,
  opts: { web?: { url: string; path: string }; app?: string; file?: string }
): { title: string; items: string[] }[] {
  const file = opts.file ?? 'Excel/CSV';
  const out: { title: string; items: string[] }[] = [];
  if (opts.web) {
    out.push({
      title: `Option 1: ${name} website (${file})`,
      items: [
        `Login to ${opts.web.url}`,
        opts.web.path,
        `Choose ${file} as the format and download it`,
        COLUMN_TIP,
        'Upload the downloaded file below',
      ],
    });
  }
  if (opts.app) {
    out.push({
      title: `${opts.web ? 'Option 2' : 'Option 1'}: ${name} mobile app`,
      items: [
        `Open the ${name} app and log in`,
        opts.app,
        `Download as ${file}, then share/save it to your phone or email it to yourself`,
        'Upload the downloaded file below',
      ],
    });
  }
  out.push({ title: 'Not finding it?', items: [FALLBACK_TIP] });
  return out;
}

// Exports that carry no currency / asset-class column get sensible defaults per broker.
const BROKER_PARSE_HINTS: Record<string, ParseOptions> = {
  vested: { currency: 'USD', defaultClass: 'stock' },
  stockal: { currency: 'USD', defaultClass: 'stock' },
  ibkr: { currency: 'USD', defaultClass: 'stock' },
  kuvera: { defaultClass: 'equity_mutual_fund' },
  mfcentral: { defaultClass: 'equity_mutual_fund' },
  groww: {},
};

const BROKERS: Broker[] = [
  {
    key: 'zerodha',
    name: 'Zerodha',
    initial: 'Z',
    color: '#387ed1',
    steps: [
      {
        title: 'Option 1: Kite Web (CSV)',
        items: [
          'Login to kite.zerodha.com',
          'Go to Holdings',
          'Click the download icon to download the CSV file',
          'Upload the downloaded file below',
        ],
      },
      {
        title: 'Option 2: Console (XLSX)',
        items: [
          'Login to console.zerodha.com',
          'Go to Portfolio → Holdings',
          'Click Export',
          'Upload the downloaded file below',
        ],
      },
    ],
  },
  {
    key: 'groww',
    name: 'Groww',
    initial: 'G',
    color: '#00d09c',
    steps: [
      {
        title: 'Stocks (Excel/CSV)',
        items: [
          'Login to groww.in',
          'Go to Profile → Reports (Stocks)',
          'Download the Holdings Statement (or Stocks Order History) as Excel/CSV',
          'Upload the downloaded file below',
        ],
      },
      {
        title: 'Mutual Funds',
        items: [
          'Login to groww.in',
          'Go to Mutual Funds → Dashboard → Reports / Download',
          'Download your holdings or order history as Excel/CSV',
          'Upload the downloaded file below',
        ],
      },
      { title: 'Not finding it?', items: [FALLBACK_TIP] },
    ],
  },
  {
    key: 'indmoney',
    name: 'INDmoney',
    initial: 'I',
    color: '#00b386',
    steps: exportSteps('INDmoney', {
      web: { url: 'indmoney.com', path: 'Go to Portfolio → Stocks (or Mutual Funds) → open the holdings list and use the Download / Export option' },
      app: 'Go to Portfolio → Stocks / Mutual Funds → Download holdings report',
    }),
  },
  { key: 'upstox', name: 'Upstox', initial: 'U', color: '#5e2b97', steps: exportSteps('Upstox', {
      web: { url: 'upstox.com (Reports section)', path: 'Go to Reports → Holdings (or Holdings Statement) and pick today’s date' },
      app: 'Go to Account → Reports → Holdings Statement',
    }) },
  {
    key: 'icici',
    name: 'ICICI Direct',
    initial: 'I',
    color: '#e2711d',
    steps: exportSteps('ICICI Direct', {
      web: { url: 'icicidirect.com', path: 'Go to Portfolio → Equity → Holdings and click the Download (Excel/CSV) icon' },
      app: 'Go to Portfolio → Equity → Holdings and tap Download',
    }),
  },
  { key: 'cdsl', name: 'CDSL', initial: 'C', color: '#1e40af', steps: exportSteps('CDSL', {
      web: { url: 'web.cdslindia.com (CDSL easi / myEasi)', path: 'Go to My Portfolio / Holdings and click Download' },
    }) },
  { key: 'angelone', name: 'Angel One', initial: 'A', color: '#e64a19', steps: exportSteps('Angel One', {
      web: { url: 'trade.angelone.in', path: 'Go to Portfolio → Holdings and click the Download icon (or Reports → Holdings)' },
      app: 'Go to Profile → Reports → Holdings Statement',
    }) },
  { key: 'aionion', name: 'Aionion', initial: 'A', color: '#16a34a', steps: exportSteps('Aionion', {
      web: { url: 'your Aionion Capital trading portal', path: 'Go to Portfolio / Reports → Holdings and click Export' },
    }) },
  {
    key: 'chola',
    name: 'Chola Securities',
    initial: '+',
    color: '#7c3aed',
    steps: exportSteps('Chola Securities', {
      web: { url: 'your Chola Securities trading portal', path: 'Go to Portfolio / Reports → Holdings and click Export' },
      app: 'Go to Portfolio → Holdings → Download / Export',
    }),
  },
  { key: 'mstock', name: 'mstock', initial: 'M', color: '#ea580c', steps: exportSteps('mStock', {
      web: { url: 'trade.mstock.com', path: 'Go to Reports → Holdings (Demat holding statement) and click Download / Excel' },
      app: 'Go to Menu → Reports → Holdings Report',
    }) },
  { key: '5paisa', name: '5paisa', initial: '5p', color: '#0891b2', steps: exportSteps('5paisa', {
      web: { url: '5paisa.com', path: 'Go to Portfolio → Holdings and click the Download icon (or Reports → Holdings)' },
      app: 'Go to Portfolio → Holdings → Download',
    }) },
  { key: 'vested', name: 'Vested', initial: 'V', color: '#059669', steps: exportSteps('Vested', {
      web: { url: 'vestedfinance.com', path: 'Go to Portfolio → Holdings and click Download (or Reports / Statements)' },
      app: 'Go to Profile → Reports / Statements → Holdings',
    }) },
  {
    key: 'tickertape',
    name: 'Tickertape',
    initial: 'T',
    color: '#d97706',
    steps: exportSteps('Tickertape', {
      web: { url: 'tickertape.in', path: 'Open your Portfolio and use the Export / Download option' },
    }),
  },
  { key: 'stockal', name: 'Stockal', initial: 'St', color: '#dc2626', steps: exportSteps('Stockal', {
      web: { url: 'your Stockal account', path: 'Go to Portfolio → Holdings and click Download / Reports' },
      app: 'Go to Portfolio → Holdings → Download',
    }) },
  {
    key: 'ibkr',
    name: 'Interactive Brokers',
    initial: 'IB',
    color: '#b91c1c',
    steps: exportSteps('Interactive Brokers', {
      web: { url: 'Client Portal (ibkr.com)', path: 'Go to Performance & Reports → Statements → Activity → pick Period/Date, Format = CSV, then Run (open positions are included)' },
      file: 'CSV',
    }),
  },
  { key: 'kuvera', name: 'Kuvera', initial: 'K', color: '#7c3aed', steps: exportSteps('Kuvera', {
      web: { url: 'kuvera.in', path: 'Go to Reports → Holdings (or Portfolio → Download report)' },
      app: 'Go to Reports → Holdings Report',
    }) },
  {
    key: 'mfcentral',
    name: 'MFCentral CAS',
    initial: 'M',
    color: '#1d4ed8',
    steps: [
      {
        title: 'Export your CAS from MFCentral',
        items: [
          'Login to mfcentral.com',
          'Go to Statements → Consolidated Account Statement',
          'Request your CAS (it is emailed, often as a password-protected PDF)',
          'This importer reads only CSV/Excel — if you only get a PDF, copy the funds into the Standard import sample instead',
          'Upload the downloaded file below',
        ],
      },
    ],
  },
];

/**
 * Order-history exports (e.g. Groww's "Stocks Order History") have no LTP
 * column, so aggregateTransactionRows() (in importParser) can only fill in
 * invested value/avg cost — current price and P&L are left undefined,
 * which is why they'd otherwise sit at "—" in the review table until the
 * holding is saved and picked up by the regular live-price poller. This
 * fetches a one-off quote for those rows right away so the review table
 * shows real numbers instead of a blank column.
 */
function applyLiveQuote(row: ParsedRow, quoteMap: Map<string, LiveQuoteDetail>): ParsedRow {
  if (!row.symbol || !row.quantity || row.quantity <= 0 || row.currentPrice !== undefined) {
    return row;
  }
  const quote = quoteMap.get(row.symbol.trim().toUpperCase());
  if (!quote) return row;

  const value = quote.price * row.quantity;
  const pnl = row.investedValue !== undefined ? value - row.investedValue : undefined;
  const pnlPercent = pnl !== undefined && row.investedValue ? (pnl / row.investedValue) * 100 : undefined;

  return { ...row, currentPrice: quote.price, value, pnl, pnlPercent };
}

export default function Import() {
  const user = useAuthStore((s) => s.user);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const allExistingAssets = useAssetsStore((s) => s.assets);
  // Match imported rows only against the profile being imported into, so a stock that another
  // profile holds is added as new here instead of overwriting that profile's holding.
  const existingAssets = useMemo(
    () => (activeProfileId ? allExistingAssets.filter((a) => a.profileId === activeProfileId) : allExistingAssets),
    [allExistingAssets, activeProfileId]
  );
  const [importTab, setImportTab] = useState<'broker' | 'standard'>('broker');
  const [selectedBroker, setSelectedBroker] = useState<Broker>(BROKERS[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [status, setStatus] = useState<'idle' | 'parsing' | 'ready' | 'saving' | 'done' | 'error'>(
    'idle'
  );
  const [errorMsg, setErrorMsg] = useState('');
  // On by default: re-importing the same weekly broker export should update
  // each holding's price/quantity/value in place, not pile up a duplicate
  // for every past week's file.
  const [matchExisting, setMatchExisting] = useState(true);
  const [importResult, setImportResult] = useState<{ updated: number; added: number } | null>(null);

  const handleFile = async (file: File) => {
    setErrorMsg('');
    setFileName(file.name);
    // Drag-and-drop bypasses the picker's `accept` filter, and a very large
    // file would freeze the tab while parsing — check both up front.
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      setStatus('error');
      setErrorMsg('Please choose a .csv, .xlsx or .xls file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setStatus('error');
      setErrorMsg('That file is too large (over 10 MB). Export a smaller range and try again.');
      return;
    }
    setStatus('parsing');
    try {
      const parsed = await parseSpreadsheetFile(file, BROKER_PARSE_HINTS[selectedBroker.key]);
      if (parsed.length === 0) {
        setStatus('error');
        setErrorMsg('No rows found in that file.');
        return;
      }
      setRows(parsed);
      setStatus('ready');

      // Best-effort: fill in current price/P&L for rows the parser
      // couldn't (order-history imports like Groww's have no LTP column).
      // Merged in by symbol once the quotes arrive, so it doesn't clobber
      // any asset-class edits or row removals made in the meantime.
      const needsLivePrice = parsed.filter(
        (r) => r.symbol && r.quantity && r.quantity > 0 && r.currentPrice === undefined
      );
      if (needsLivePrice.length > 0) {
        fetchLiveQuotes(
          needsLivePrice.map((r) => ({ key: r.symbol!, isin: r.isin, name: r.name }))
        )
          .then((quoteMap) => {
            if (quoteMap.size === 0) return;
            setRows((prev) => prev.map((r) => applyLiveQuote(r, quoteMap)));
          })
          .catch(() => {
            // Leave the row as-is; it'll still get corrected once saved.
          });
      }
    } catch (e) {
      setStatus('error');
      setErrorMsg(e instanceof Error ? e.message : 'Could not read that file.');
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  // Picked up straight from the OS file picker onboarding's "Import from
  // Broker" opened directly — parse it immediately instead of making the
  // person click through and browse for the same file again.
  useEffect(() => {
    const file = takePendingImportFile();
    if (file) handleFile(file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateRowClass = (index: number, assetClass: AssetClass) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, assetClass } : r)));
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const validRows = rows.filter((r) => r.valid);
  const totalValue = validRows.reduce((s, r) => s + r.value, 0);
  const preview = rowsToAssets(validRows, existingAssets, matchExisting);

  const handleImport = async () => {
    if (!user || validRows.length === 0) return;
    setStatus('saving');
    try {
      const { assets, updatedCount, addedCount } = rowsToAssets(rows, existingAssets, matchExisting);
      // File imported holdings under the profile that's selected right now, like
      // the Add Asset form does — otherwise they have no owner and don't show
      // up when a specific profile is selected. Holdings that already belong to
      // a profile keep it.
      const withProfile = activeProfileId ? assets.map((a) => (a.profileId ? a : { ...a, profileId: activeProfileId })) : assets;
      // Imported stocks/ETFs start as "Known" so their marker is never empty.
      const stamped = withProfile.map(withDefaultKnown);
      await bulkUpsertDocs(user, 'assets', stamped);
      setImportResult({ updated: updatedCount, added: addedCount });
      setStatus('done');
    } catch (e) {
      setStatus('error');
      setErrorMsg(e instanceof Error ? e.message : 'Could not save assets.');
    }
  };

  const reset = () => {
    setRows([]);
    setFileName('');
    setStatus('idle');
    setErrorMsg('');
    setImportResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Import" />

      {status === 'idle' && (
        <SegmentedControl<'broker' | 'standard'>
          value={importTab}
          onChange={setImportTab}
          items={[
            { key: 'broker', label: 'Import from broker' },
            { key: 'standard', label: 'Standard import' },
          ]}
        />
      )}

      {status === 'idle' && importTab === 'broker' && (
        <>
          <div className="bg-surface rounded-2xl border border-line p-6 space-y-4">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-ink">Select Broker</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {BROKERS.map((b) => (
                <button
                  key={b.key}
                  onClick={() => setSelectedBroker(b)}
                  className={`flex items-center gap-2 border rounded-xl px-3 py-3 text-sm font-medium transition-colors ${
                    selectedBroker.key === b.key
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

          <div className="bg-surface rounded-2xl border border-line p-6 space-y-5">
            <h3 className="font-semibold text-ink">How to Export from {selectedBroker.name}</h3>
            {selectedBroker.steps.map((s) => (
              <div key={s.title}>
                <p className="text-sm font-semibold text-ink mb-2">{s.title}</p>
                <ol className="list-decimal list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
                  {s.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className="bg-surface rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-brand-400 dark:hover:border-brand-600 transition-colors p-12 flex flex-col items-center justify-center gap-3 cursor-pointer text-center"
          >
            <UploadCloud className="text-brand-500 dark:text-brand-300" size={36} />
            <p className="text-sm font-medium text-ink-2">
              Drop your {selectedBroker.name} export here, or click to browse
            </p>
            <p className="text-xs text-muted">Supports .csv, .xlsx, .xls</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>
        </>
      )}

      {status === 'idle' && importTab === 'standard' && (
        <>
          <div className="bg-surface rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            <div className="flex-1">
              <p className="text-sm font-medium text-ink">New to importing?</p>
              <p className="text-xs text-muted mt-0.5">
                Download a starter template with sample mutual funds, stocks, gold, and fixed
                deposits — fill it in and drop it back here.
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => exportToCsv('aurafin-import-template', IMPORT_TEMPLATE_ROWS)}
                className="flex items-center gap-1.5 border border-line hover:border-brand-400 dark:hover:border-brand-600 hover:text-brand-600 dark:hover:text-brand-300 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg text-xs font-medium"
              >
                <FileText size={14} />
                CSV Template
              </button>
              <button
                onClick={() =>
                  exportToXlsx('aurafin-import-template', IMPORT_TEMPLATE_ROWS, 'Holdings')
                }
                className="flex items-center gap-1.5 border border-line hover:border-brand-400 dark:hover:border-brand-600 hover:text-brand-600 dark:hover:text-brand-300 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg text-xs font-medium"
              >
                <FileSpreadsheet size={14} />
                Excel Template
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className="bg-surface rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-brand-400 dark:hover:border-brand-600 transition-colors p-12 flex flex-col items-center justify-center gap-3 cursor-pointer text-center"
          >
            <UploadCloud className="text-brand-500 dark:text-brand-300" size={36} />
            <p className="text-sm font-medium text-ink-2">
              Drop a CSV or Excel file here, or click to browse
            </p>
            <p className="text-xs text-muted">
              Supports .csv, .xlsx, .xls — mutual funds, stocks, gold, FDs and more. Columns like
              Name, Value, Asset Class, and Currency are auto-detected
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>
        </>
      )}

      {status === 'parsing' && (
        <div className="bg-surface rounded-2xl border border-line p-12 text-center text-muted text-sm">
          Reading {fileName}...
        </div>
      )}

      {status === 'error' && (
        <div className="bg-surface rounded-2xl border border-red-200 p-6 flex items-start gap-3">
          <AlertCircle className="text-red-500 dark:text-red-400 shrink-0" size={20} />
          <div>
            <p className="text-sm font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
            <button onClick={reset} className="text-xs text-brand-600 dark:text-brand-300 font-medium mt-2">
              Try another file
            </button>
          </div>
        </div>
      )}

      {status === 'done' && (
        <div className="bg-surface rounded-2xl border border-brand-200 dark:border-brand-700 p-8 text-center">
          <CheckCircle2 className="text-brand-500 dark:text-brand-300 mx-auto mb-3" size={36} />
          <p className="text-sm font-medium text-ink">
            {importResult && importResult.updated > 0
              ? `Updated ${importResult.updated} existing holding${importResult.updated === 1 ? '' : 's'}${
                  importResult.added > 0
                    ? ` and added ${importResult.added} new one${importResult.added === 1 ? '' : 's'}`
                    : ''
                }`
              : `Imported ${validRows.length} assets worth ${formatCurrency(totalValue)}`}
          </p>
          <button
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors mt-4 bg-brand-600 hover:bg-brand-700 text-white"
          >
            Import Another File
          </button>
        </div>
      )}

      {(status === 'ready' || status === 'saving') && (
        <div className="space-y-4">
          <div className="bg-surface rounded-2xl border border-line p-4 flex items-center justify-between text-sm">
            <div>
              <span className="font-medium text-ink">{fileName}</span>
              <span className="text-muted ml-2">
                {validRows.length} of {rows.length} rows ready · {formatCurrency(totalValue)} total
              </span>
            </div>
            <button onClick={reset} className="text-xs text-muted hover:text-slate-600 dark:hover:text-slate-300">
              Cancel
            </button>
          </div>

          <div className="bg-surface rounded-2xl border border-line overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 text-muted text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Asset Class</th>
                  <th className="px-4 py-3 font-medium">Invested</th>
                  <th className="px-4 py-3 font-medium">Current Price</th>
                  <th className="px-4 py-3 font-medium">Current Value</th>
                  <th className="px-4 py-3 font-medium">P&L</th>
                  <th className="px-4 py-3 font-medium">Currency</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, i) => (
                  <tr key={i} className={r.valid ? '' : 'bg-red-50/40 dark:bg-red-900/30'}>
                    <td className="px-4 py-3 text-ink">{r.name || '—'}</td>
                    <td className="px-4 py-3">
                      <CustomSelect
                        value={r.assetClass}
                        onChange={(v) => updateRowClass(i, v as AssetClass)}
                        className="border border-line rounded-lg px-2 py-1 text-xs w-40"
                        options={ASSET_CLASS_OPTIONS}
                      />
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {r.investedValue ? formatPreciseCurrency(r.investedValue, r.currency) : '—'}
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {r.currentPrice
                        ? formatPreciseCurrency(r.currentPrice, r.currency)
                        : r.quantity && r.quantity > 0 && r.value > 0
                          ? formatPreciseCurrency(r.value / r.quantity, r.currency)
                          : '—'}
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {r.value > 0 ? formatCurrency(r.value, r.currency) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {r.pnl !== undefined ? (
                        <span className={r.pnl >= 0 ? 'text-brand-600 dark:text-brand-300' : 'text-red-500 dark:text-red-400'}>
                          {r.pnl >= 0 ? '+' : ''}
                          {formatPreciseCurrency(r.pnl, r.currency)}
                          {r.pnlPercent !== undefined && (
                            <span className="text-xs ml-1">
                              ({r.pnl >= 0 ? '+' : ''}
                              {hideNumber(r.pnlPercent.toFixed(2))}%)
                            </span>
                          )}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{r.currency}</td>
                    <td className="px-4 py-3">
                      {r.valid ? (
                        <span className="text-xs text-brand-600 dark:text-brand-300">Ready</span>
                      ) : (
                        <span className="text-xs text-red-500 dark:text-red-400">Skipped</span>
                      )}
                      <button
                        onClick={() => {
                          void confirmAction({ title: 'Remove this row?', description: 'It will not be imported.', confirmLabel: 'Remove' }).then((ok) => { if (ok) removeRow(i); });
                        }}
                        className="text-xs text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 ml-3"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <label className="flex items-start gap-3 bg-surface border border-line rounded-2xl px-4 py-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={matchExisting}
              onChange={(e) => setMatchExisting(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand-600 shrink-0"
            />
            <span>
              <span className="block text-sm font-medium text-ink-2">
                Update matching holdings instead of duplicating them
              </span>
              <span className="block text-xs text-muted mt-0.5">
                Matches by trading symbol (or name) and asset type. Turn this on before re-importing the
                same weekly export so prices/quantities refresh in place — turn it off if you actually want
                a second, separate entry.
              </span>
            </span>
          </label>

          {matchExisting && (preview.updatedCount > 0 || preview.addedCount > 0) && (
            <p className="text-xs text-muted px-1">
              Will update <strong className="text-ink-2">{preview.updatedCount}</strong>{' '}
              existing holding{preview.updatedCount === 1 ? '' : 's'} and add{' '}
              <strong className="text-ink-2">{preview.addedCount}</strong> new one
              {preview.addedCount === 1 ? '' : 's'}.
            </p>
          )}

          <button
            onClick={handleImport}
            disabled={validRows.length === 0 || status === 'saving'}
            className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white py-3 rounded-lg text-sm font-medium"
          >
            {status === 'saving'
              ? 'Saving...'
              : `Import ${validRows.length} Asset${validRows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      )}
    </div>
  );
}
