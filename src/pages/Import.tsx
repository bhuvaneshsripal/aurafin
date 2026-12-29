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
import { formatCurrency } from '../utils/privateFormat';
import { withDefaultKnown } from '../utils/holdingKnown';
import { exportToCsv, exportToXlsx, IMPORT_TEMPLATE_ROWS } from '../utils/exportCsv';
import { SPREADSHEET_ACCEPT, takePendingImportFile } from '../utils/pendingImportFile';
import type { AssetClass } from '../types';
import ImportReview from '../components/ImportReview';
import { Link } from 'react-router-dom';
import BrokerLogo from '../components/BrokerLogo';
import LinkedText from '../components/LinkedText';
import { PageHeader, SegmentedControl } from '../components/ui';

interface Broker {
  key: string;
  name: string;
  initial: string;
  color: string;
  steps: { title: string; items: string[] }[];
}


const UPLOAD = 'Upload the downloaded file below';
const FALLBACK_TIP =
  'No Excel/CSV download (or only a PDF)? Open the Standard import tab, download the template, fill in your holdings and upload it';

type Steps = Broker['steps'];
const guide = (title: string, ...items: string[]) => ({ title, items: [...items, UPLOAD] });
const fallback = { title: 'If the file does not import', items: [FALLBACK_TIP] };

/** For brokers whose export menu we could not confirm: no made-up menu paths. */
const unconfirmed = (name: string): Steps => [
  guide(
    `${name}: exact menu not confirmed`,
    `Log in to ${name} and look in Reports or Portfolio for a holdings statement`,
    'Download it as Excel or CSV, if offered'
  ),
  fallback,
];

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
      guide(
        'Option 1: Console website (XLSX)',
        'Log in to console.zerodha.com',
        'Click Portfolio, then Holdings',
        'Click XLSX beside Download'
      ),
      guide(
        'Option 2: Kite mobile app (XLSX)',
        'Tap the profile icon at the top right',
        'Under Console, find Portfolio',
        'Tap XLSX'
      ),
      guide(
        'Option 3: Kite website (CSV)',
        'Log in to kite.zerodha.com',
        'Go to Holdings',
        'Click Download to save the CSV'
      ),
      fallback,
    ],
  },
  {
    key: 'groww',
    name: 'Groww',
    initial: 'G',
    color: '#00d09c',
    steps: [
      guide(
        'Stocks: groww.in or app',
        'Open your profile, then Reports',
        'Under Holdings, choose the Stocks holdings statement (not order history)',
        'Pick the date and click Download'
      ),
      guide(
        'Mutual funds',
        'Open your profile, then Reports',
        'Under Holdings, choose the Mutual Funds holdings statement',
        'Download it (upload it separately from the stocks file)'
      ),
      fallback,
    ],
  },
  {
    key: 'indmoney',
    name: 'INDmoney',
    initial: 'I',
    color: '#00b386',
    steps: [
      guide(
        'Indian stocks: INDmoney website',
        'Click your profile icon, then Tax and Other Reports',
        'Next to Investment Income, open Download Report and choose Other Reports',
        'Click INDstocks',
        'Under Holding Statement, click Download for the current financial year',
        'If it downloads as a PDF, use the Standard import template instead'
      ),
      fallback,
    ],
  },
  {
    key: 'upstox',
    name: 'Upstox',
    initial: 'U',
    color: '#5e2b97',
    steps: unconfirmed('Upstox'),
  },
  {
    key: 'icici',
    name: 'ICICI Direct',
    initial: 'I',
    color: '#e2711d',
    steps: [
      guide(
        'ICICI Direct website (Excel or CSV)',
        'Log in at icicidirect.com',
        'Click Portfolio, then choose Stocks',
        'Click Download, choose Summary (not All Transaction), then Excel or CSV'
      ),
      fallback,
    ],
  },
  {
    key: 'cdsl',
    name: 'CDSL',
    initial: 'C',
    color: '#1e40af',
    steps: [
      guide(
        'CDSL My easi website (CSV)',
        'Log in to My easi at cdslindia.com (register first if you are new)',
        'Open Account Details',
        'Download the holding statement as CSV'
      ),
      fallback,
    ],
  },
  {
    key: 'angelone',
    name: 'Angel One',
    initial: 'A',
    color: '#e64a19',
    steps: [
      guide(
        'Angel One mobile app (Excel)',
        'Log in and open Portfolio',
        'Choose Equity or Mutual Funds',
        'Tap the download button at the top right'
      ),
      fallback,
    ],
  },
  {
    key: 'aionion',
    name: 'Aionion',
    initial: 'A',
    color: '#16a34a',
    steps: unconfirmed('Aionion'),
  },
  {
    key: 'chola',
    name: 'Chola Securities',
    initial: '+',
    color: '#7c3aed',
    steps: unconfirmed('Chola Securities'),
  },
  {
    key: 'mstock',
    name: 'mstock',
    initial: 'M',
    color: '#ea580c',
    steps: unconfirmed('mStock'),
  },
  {
    key: '5paisa',
    name: '5paisa',
    initial: '5p',
    color: '#0891b2',
    steps: unconfirmed('5paisa'),
  },
  {
    key: 'vested',
    name: 'Vested',
    initial: 'V',
    color: '#059669',
    steps: unconfirmed('Vested'),
  },
  {
    key: 'tickertape',
    name: 'Tickertape',
    initial: 'T',
    color: '#d97706',
    steps: unconfirmed('Tickertape'),
  },
  {
    key: 'stockal',
    name: 'Stockal',
    initial: 'St',
    color: '#dc2626',
    steps: unconfirmed('Stockal'),
  },
  {
    key: 'ibkr',
    name: 'Interactive Brokers',
    initial: 'IB',
    color: '#b91c1c',
    steps: [
      guide(
        'Client Portal (CSV)',
        'Log in to Client Portal',
        'Go to Performance & Reports, then Statements',
        'Click the Run arrow next to Activity',
        'Choose the period (Daily for the latest business day) and set the format to CSV, in English',
        'Run it and save the file'
      ),
      fallback,
    ],
  },
  {
    key: 'kuvera',
    name: 'Kuvera',
    initial: 'K',
    color: '#7c3aed',
    steps: [
      guide(
        'Kuvera website (Excel)',
        'Open the Portfolio tab',
        'Click Manage Funds, then Download Reports',
        'Choose the date and click the Excel icon (not PDF)'
      ),
      fallback,
    ],
  },
  {
    key: 'mfcentral',
    name: 'MFCentral CAS',
    initial: 'M',
    color: '#1d4ed8',
    steps: [
      {
        title: 'MFCentral gives a PDF, which cannot be imported',
        items: [
          'Log in at mfcentral.com and request your Consolidated Account Statement',
          'Open the Standard import tab and download the template',
          'Copy each fund name, units and value from the PDF into the template',
          UPLOAD,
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
      if (!parsed.some((r) => r.valid)) {
        setStatus('error');
        setErrorMsg('No holdings found in that file. It needs a stock or fund name, with a quantity or value.');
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
    // Arrived from the intro wizard: it is finished now that this page is showing.
    if (useAuthStore.getState().needsOnboarding) useAuthStore.getState().completeOnboarding();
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
                <p className="text-sm font-semibold text-ink mb-2"><LinkedText text={s.title} /></p>
                <ol className="list-decimal list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
                  {s.items.map((item, i) => (
                    <li key={i}><LinkedText text={item} /></li>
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
              accept={SPREADSHEET_ACCEPT}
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
              accept={SPREADSHEET_ACCEPT}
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
          <div className="mt-5 flex flex-col sm:flex-row justify-center gap-2">
            <Link to="/wealth" className="inline-flex items-center justify-center h-11 px-5 text-sm font-semibold rounded-xl bg-brand-600 hover:bg-brand-700 text-white">
              View holdings
            </Link>
            <button type="button" onClick={reset} className="h-11 px-5 text-sm font-semibold rounded-xl border border-line text-ink hover:bg-surface-hover">
              Import another file
            </button>
          </div>
        </div>
      )}

      {(status === 'ready' || status === 'saving') && (
        <div className="space-y-4">
          <ImportReview
            fileName={fileName}
            rows={rows}
            onClassChange={updateRowClass}
            onRemove={removeRow}
            onCancel={reset}
          />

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

          <div className="sticky bottom-28 md:bottom-4 z-20">
            <button
              type="button"
              onClick={handleImport}
              disabled={validRows.length === 0 || status === 'saving'}
              className="w-full h-12 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-semibold shadow-lg"
            >
              {status === 'saving' ? 'Saving…' : `Import ${validRows.length} holding${validRows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
