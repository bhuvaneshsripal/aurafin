import { useNavigate } from 'react-router-dom';
import {
  Bell, ChevronUp, Hand, Bookmark, BookOpen, Calculator, CircleUserRound, Eye, FileUp, Gem, Globe, LayoutDashboard,
  LineChart, Lock, Newspaper, X, LogOut, Moon, PieChart, Plus, Search, Settings as SettingsIcon, Share2, ShieldCheck, Smartphone, Target, TrendingUp, Users, Wallet,
  NotebookPen } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Button, Card, PageHeader } from '../components/ui';
import ValuationIcon from '../components/icons/ValuationIcon';
import { SHORTCUT_GROUPS } from '../config/shortcuts';
import { APP_VERSION } from '../config/version';

/* ───────────── Annotated pictures ─────────────
 * Each guide has a picture of the screen with numbered circles. The circle
 * numbers match the notes beside it. Pictures are drawn from the app's own
 * colours (so they follow light/dark mode) and use sample numbers. */

/** Two hand-drawn loops (as if circled with a red pen). Both overshoot where they start and end. */
const LOOPS = [
  'M10 26 C 18 6, 66 0, 92 16 C 106 28, 100 72, 80 88 C 58 102, 16 98, 5 72 C -2 52, 6 34, 22 18 C 32 10, 44 6, 58 6',
  'M88 14 C 70 0, 24 2, 8 22 C -4 40, 2 78, 22 92 C 44 104, 86 100, 98 76 C 106 56, 100 30, 82 14 C 74 8, 62 4, 50 4',
];

/** Circles an element in red pen and numbers it. Wrap the part of the picture you mean. */
function Mark({ n, children, inline, className = '' }: { n: number; children: ReactNode; inline?: boolean; className?: string }) {
  return (
    <div className={`relative ${inline ? 'inline-block' : ''} rounded-lg ${className}`}>
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] z-10 overflow-visible">
        <path d={LOOPS[n % 2]} fill="none" stroke="#e11d2e" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute -top-4 -left-4 z-20 h-[22px] w-[22px] rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shadow-md">
        {n}
      </span>
      {children}
    </div>
  );
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface-muted overflow-hidden" role="img" aria-label={`${title} screen with numbered notes`}>
      <div className="flex items-center gap-1.5 px-3 h-8 border-b border-line bg-surface">
        <span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" />
        <span className="ml-2 text-[11px] font-medium text-muted">{title}</span>
      </div>
      <div className="p-4 pt-5 min-h-[250px]">{children}</div>
    </div>
  );
}

const bar = 'rounded-full bg-line';
const Line = ({ w = 'w-full' }: { w?: string }) => <div className={`${bar} h-2 ${w}`} />;

function Trend({ up = true, h = 'h-12' }: { up?: boolean; h?: string }) {
  const d = up ? 'M0 36 L20 30 L40 33 L60 22 L80 24 L100 12 L120 6' : 'M0 8 L20 14 L40 12 L60 24 L80 22 L100 32 L120 36';
  return (
    <svg viewBox="0 0 120 42" preserveAspectRatio="none" className={`w-full ${h}`}>
      <path d={d} fill="none" stroke={up ? 'var(--color-brand-500)' : 'var(--color-red-500)'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Band() {
  return (
    <svg viewBox="0 0 120 50" preserveAspectRatio="none" className="w-full h-16">
      <path d="M0 34 L40 28 L80 16 L120 4 L120 46 L80 38 L40 34 L0 34 Z" fill="var(--color-brand-500)" opacity="0.18" />
      <path d="M0 34 L40 31 L80 27 L120 24" fill="none" stroke="var(--color-brand-600)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Donut() {
  const segs = [['var(--color-brand-600)', 46], ['var(--color-accent-500)', 26], ['var(--color-amber-400)', 16], ['var(--color-orange-400)', 12]] as const;
  let offset = 25;
  return (
    <svg viewBox="0 0 42 42" className="h-24 w-24 shrink-0">
      {segs.map(([c, v]) => {
        const el = <circle key={c} cx="21" cy="21" r="15.9" fill="none" stroke={c} strokeWidth="6" strokeDasharray={`${v} ${100 - v}`} strokeDashoffset={offset} />;
        offset -= v;
        return el;
      })}
    </svg>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  const c = tone === 'up' ? 'text-brand-600 dark:text-brand-400' : tone === 'down' ? 'text-red-600 dark:text-red-400' : 'text-ink';
  return (
    <div className="rounded-lg bg-surface border border-line p-2 min-w-0">
      <p className="text-[10px] text-muted truncate">{label}</p>
      <p className={`text-[13px] font-semibold ${c}`}>{value}</p>
    </div>
  );
}

function Chips({ items, active = 0 }: { items: string[]; active?: number }) {
  return (
    <div className="flex gap-1 overflow-hidden">
      {items.map((t, i) => (
        <span key={t} className={`text-[11px] font-medium px-2 py-1 rounded-md whitespace-nowrap ${i === active ? 'bg-brand-600 text-white' : 'bg-surface text-muted border border-line'}`}>{t}</span>
      ))}
    </div>
  );
}

function Row({ a, b, c, down, flag }: { a: string; b: string; c: string; down?: boolean; flag?: string }) {
  return (
    <div className="flex items-center gap-2 py-2 border-b border-line-soft last:border-0 px-1">
      <span className="h-6 w-6 rounded-full bg-brand-50 dark:bg-brand-500/15 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-ink truncate">{a}</p>
        <p className="text-[10px] text-muted truncate">{b}</p>
      </div>
      {flag && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 flex items-center gap-1"><Bell size={9} />{flag}</span>}
      <span className={`text-[11px] font-semibold ${down ? 'text-red-600 dark:text-red-400' : 'text-brand-600 dark:text-brand-400'}`}>{c}</span>
    </div>
  );
}

const gap = <div className="h-4" />;

const pictures: Record<string, ReactNode> = {
  account: (
    <Frame title="Account menu">
      <div className="mx-auto w-60 rounded-xl border border-line bg-surface shadow-lg">
        <div className="p-3 pl-5 border-b border-line-soft">
          <Mark n={1} className="flex items-center gap-2 p-1.5">
            <CircleUserRound size={26} className="text-muted" />
            <span className="text-sm font-semibold text-ink">Your name</span>
          </Mark>
        </div>
        <div className="p-2 pl-4 pr-3 space-y-3">
          <Mark n={2} className="flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-ink-2"><BookOpen size={16} className="text-muted" />Tutorial</Mark>
          <Mark n={3} className="flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-ink-2"><Moon size={16} className="text-muted" />Dark mode</Mark>
          <Mark n={4} className="flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-red-600 dark:text-red-400"><LogOut size={16} />Log out</Mark>
        </div>
      </div>
    </Frame>
  ),
  topbar: (
    <Frame title="Top bar">
      <div className="flex items-center justify-end gap-5 pr-2">
        <Mark n={1} className="p-1.5"><Search size={18} className="text-muted" /></Mark>
        <Mark n={2} className="h-8 w-8 rounded-lg bg-brand-600 text-white flex items-center justify-center"><Plus size={18} /></Mark>
        <Mark n={3} className="p-1.5"><Eye size={18} className="text-muted" /></Mark>
        <Mark n={4} className="p-1.5"><Bell size={18} className="text-muted" /></Mark>
        <CircleUserRound size={24} className="text-muted" />
      </div>
      <div className="mt-9">
        <Mark n={5} inline className="p-1"><Chips items={['Expense', 'Income', 'Transfer', 'Asset', 'Liability', 'Snapshot']} /></Mark>
      </div>
      <p className="mt-6 text-[10px] text-muted">Sample top bar. On a phone the eye sits in the middle of the bottom bar instead.</p>
    </Frame>
  ),
  bottombar: (
    <Frame title="Phone bottom bar">
      <div className="mx-auto w-64">
        <div className="grid grid-cols-3 gap-2 mb-8">
          {['Watchlist', 'Performance', 'Money', 'Aura Today', 'Essentials', 'Import'].map((t) => (
            <div key={t} className="rounded-lg border border-line bg-surface px-1 py-2.5 text-center text-[10px] font-medium text-ink-2">{t}</div>
          ))}
        </div>
        <div className="relative flex flex-col items-center">
          <Mark n={1} className="flex flex-col items-center gap-0.5 px-3 py-1 text-brand-600 dark:text-brand-400">
            <ChevronUp size={16} /><ChevronUp size={16} className="-mt-3 opacity-60" />
            <span className="text-[10px] font-semibold">Swipe up</span>
          </Mark>
          <div className="mt-6 w-full">
            <Mark n={2} className="flex items-center justify-around rounded-full border border-line bg-surface px-3 py-2.5 shadow-md">
              <LayoutDashboard size={18} className="text-muted" />
              <Gem size={18} className="text-muted" />
              <span className="h-9 w-9 rounded-full border-2 border-brand-600 text-brand-600 bg-surface flex items-center justify-center -mt-1"><Eye size={18} /></span>
              <NotebookPen size={18} className="text-muted" />
              <SettingsIcon size={18} className="text-muted" />
            </Mark>
          </div>
          <div className="mt-6">
            <Mark n={3} className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-medium text-ink-2"><Hand size={14} className="text-muted" />Finger starts on the bar</Mark>
          </div>
        </div>
      </div>
    </Frame>
  ),
  profiles: (
    <Frame title="Profiles">
      <div className="flex justify-end pr-2">
        <Mark n={1} className="p-1.5">
          <div className="flex -space-x-2">
            <span className="h-7 w-7 rounded-full bg-slate-400 border-2 border-surface flex items-center justify-center text-white"><Users size={13} /></span>
            <span className="h-7 w-7 rounded-full bg-brand-600 border-2 border-surface flex items-center justify-center text-[11px] font-semibold text-white">A</span>
            <span className="h-7 w-7 rounded-full bg-indigo-500 border-2 border-surface flex items-center justify-center text-[11px] font-semibold text-white">R</span>
          </div>
        </Mark>
      </div>
      <div className="mt-6 ml-auto w-48">
        <Mark n={2} className="bg-surface border border-line py-1 text-[11px] text-ink-2">
          <div className="px-3 py-1.5">All profiles</div>
          <div className="px-3 py-1.5 font-semibold text-ink">Asha ✓</div>
          <div className="px-3 py-1.5">Ravi</div>
          <div className="px-3 py-1.5 border-t border-line-soft text-muted">Manage profiles</div>
        </Mark>
      </div>
      <div className="mt-6">
        <Mark n={3} className="p-2 bg-surface flex items-center justify-between">
          <span className="text-[11px] text-ink">Family Profiles · 2/5</span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">Default</span>
        </Mark>
      </div>
    </Frame>
  ),
  overview: (
    <Frame title="Overview">
      <Mark n={1} className="p-3 bg-surface">
        <div className="flex items-center justify-between">
          <p className="text-[10px] text-muted">Net worth</p>
          <Chips items={['1D', '1W', '1M', '1Y']} />
        </div>
        <p className="text-[24px] font-semibold text-ink leading-tight">₹ 24,60,000</p>
      </Mark>
      {gap}
      <Mark n={2} className="grid grid-cols-3 gap-1.5 p-1.5">
        <Tile label="Invested" value="₹ 20.4L" /><Tile label="Profit / loss" value="+₹ 4.2L" tone="up" /><Tile label="XIRR" value="14.1%" tone="up" />
      </Mark>
      {gap}
      <Mark n={3} className="grid grid-cols-3 gap-1.5 p-1.5 bg-surface">
        <Tile label="Today" value="+₹ 2,180" tone="up" /><Tile label="This week" value="+₹ 6,400" tone="up" /><Tile label="This month" value="-₹ 1,100" tone="down" />
      </Mark>
      {gap}
      <Mark n={4} className="px-3 py-2 bg-surface flex items-center justify-between"><span className="text-[11px] font-medium text-ink">Net worth over time · Allocation · Cashflow · Goals · Top holdings</span></Mark>
    </Frame>
  ),
  score: (
    <Frame title="Wealth › Allocation › Portfolio score">
      <div className="flex items-center gap-4">
        <Mark n={1} className="p-1.5 bg-surface"><div className="h-16 w-16 rounded-full border-[6px] border-amber-400 flex flex-col items-center justify-center"><span className="text-[15px] font-semibold text-ink leading-none">72</span><span className="text-[9px] text-muted">Average</span></div></Mark>
        <div className="flex-1 min-w-0">
          <Mark n={2} className="px-2 bg-surface">
            <Row a="Single stock max 5%" b="2 stocks are above the limit" c="15/20" down />
            <Row a="Capital allocation" b="Large, mid and small cap" c="9/10" />
          </Mark>
        </div>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface"><p className="text-[10px] text-muted">More in</p><p className="text-[11px] font-medium text-ink">Sample stock (7.2%) · Trim ₹ 54,000</p></Mark></div>
      <div className="mt-5 flex justify-end"><Mark n={4} inline className="px-3 py-1.5 bg-brand-600 text-white text-[12px] font-semibold">View full report</Mark></div>
    </Frame>
  ),
  wealth: (
    <Frame title="Wealth">
      <Mark n={1} inline className="p-1"><Chips items={['Assets', 'Liabilities', 'Performance', 'Weekly AVG', 'Trades', 'IPO']} /></Mark>
      <div className="flex items-center gap-3 mt-5">
        <Mark n={2} className="p-2 shrink-0"><Donut /></Mark>
        <div className="flex-1 min-w-0">
          <Mark n={3} className="px-2 bg-surface">
            <Row a="Reliance Industries" b="Avg ₹ 2,410 · 12 shares" c="+14.2%" />
            <Row a="Nifty 50 index fund" b="Monthly SIP" c="+9.8%" />
          </Mark>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-3">
        <Mark n={4} inline className="px-3 py-1.5 border border-line bg-surface text-ink-2 text-[12px] font-semibold">Advanced</Mark>
        <Mark n={5} inline className="px-3 py-1.5 bg-brand-600 text-white text-[12px] font-semibold">+ Add</Mark>
      </div>
    </Frame>
  ),
  holding: (
    <Frame title="Holding details">
      <Mark n={1} className="p-2 bg-surface flex items-center justify-between"><span className="text-[12px] font-semibold text-ink">COFORGE · NSE</span><span className="text-[12px] font-semibold text-ink">₹2,065.00</span></Mark>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Mark n={2} className="rounded-xl bg-brand-50 dark:bg-brand-500/15 py-2 text-center text-[11px] font-semibold text-brand-700 dark:text-brand-300">Buy</Mark>
        <div className="rounded-xl bg-red-50 dark:bg-red-500/15 py-2 text-center text-[11px] font-semibold text-red-600 dark:text-red-400">Sell</div>
        <div className="rounded-xl border border-line bg-surface py-2 text-center text-[11px] font-semibold text-ink">Dividend</div>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface"><Trend h="h-10" /><div className="mt-1"><Chips items={['1D', '1M', '1Y']} /></div></Mark></div>
      <div className="mt-5"><Mark n={4} className="p-2 bg-surface grid grid-cols-2 gap-2"><Tile label="Unrealised returns" value="-₹15.00" tone="down" /><Tile label="1D returns" value="+₹2.00" tone="up" /></Mark></div>
    </Frame>
  ),
  trades: (
    <Frame title="Wealth › Trades">
      <Mark n={1} inline className="p-1"><Chips items={['Today', 'Yesterday', '7 days', '30 days', 'Custom']} /></Mark>
      <div className="grid grid-cols-3 gap-2 mt-5">
        <Tile label="Buys" value="2" tone="up" /><Tile label="Sells" value="1" tone="down" /><Mark n={2} className="bg-surface"><Tile label="Realised" value="+₹1,240" tone="up" /></Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="px-2 bg-surface"><Row a="Coforge · Sell" b="1 × ₹2,065" c="+₹1,240" /><Row a="Reliance · Buy" b="2 × ₹2,410" c="₹4,820" /></Mark></div>
    </Frame>
  ),
  analytics: (
    <Frame title="Wealth › Analytics">
      <Mark n={1} inline className="p-1"><Chips items={['Allocation', 'Risk', 'Tax', 'Projection', 'Calendar']} active={3} /></Mark>
      <div className="mt-5"><Mark n={2} className="p-2 bg-surface"><Band /></Mark></div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Mark n={3} className="p-2 bg-surface"><p className="text-[10px] text-muted">Tax-loss harvesting</p><Line w="w-2/3" /></Mark>
        <Mark n={4} className="p-2 bg-surface"><p className="text-[10px] text-muted">Turning long-term soon</p><Line w="w-1/2" /></Mark>
      </div>
    </Frame>
  ),
  performance: (
    <Frame title="Performance">
      <Mark n={1} inline className="p-1"><Chips items={['All', 'Stocks', 'ETFs', 'Mutual Funds', 'Gold', 'Crypto']} /></Mark>
      <div className="mt-5 flex gap-2 flex-wrap">
        <Mark n={2} inline className="p-1"><Chips items={['All', 'Active', 'Partially Sold', 'Sold']} /></Mark>
        <Mark n={3} inline className="p-1"><Chips items={['Today', 'This Week', 'This Year']} active={2} /></Mark>
      </div>
      <div className="mt-5"><Mark n={4} className="px-2 bg-surface"><Row a="Reliance Industries" b="Invested ₹ 28,900" c="+₹ 4,120" /><Row a="Suzlon (sold)" b="Booked" c="-₹ 610" down /></Mark></div>
    </Frame>
  ),
  money: (
    <Frame title="Money">
      <Mark n={1} inline className="p-1"><Chips items={['Transactions', 'Budget', 'Accounts', 'Insights']} /></Mark>
      <div className="mt-5"><Mark n={2} className="px-2 bg-surface"><Row a="Salary" b="Bank account" c="+₹ 85,000" /><Row a="Groceries" b="Card" c="-₹ 3,420" down /><Row a="Electricity" b="Bank account" c="-₹ 1,180" down /></Mark></div>
      <div className="mt-5 flex justify-end"><Mark n={3} inline className="px-3 py-1.5 bg-brand-600 text-white text-[12px] font-semibold">+ Add</Mark></div>
    </Frame>
  ),
  essentials: (
    <Frame title="Essentials">
      <Mark n={1} inline className="p-1"><Chips items={['Financial health', 'Goals']} /></Mark>
      <div className="mt-5 grid grid-cols-[1fr_auto] gap-3 items-center">
        <Mark n={2} className="p-2 bg-surface grid grid-cols-3 gap-1.5"><Tile label="Age" value="32" /><Tile label="Income / mo" value="₹ 85k" /><Tile label="Expense / mo" value="₹ 48k" /></Mark>
        <Mark n={3} className="p-1.5 bg-surface"><div className="h-14 w-14 rounded-full border-[6px] border-brand-500 flex items-center justify-center text-[14px] font-semibold text-ink">78</div></Mark>
      </div>
      <div className="mt-5"><Mark n={4} className="p-2 bg-surface"><p className="text-[10px] text-muted mb-1">Emergency fund</p><div className="h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-brand-500 w-3/5" /></div></Mark></div>
    </Frame>
  ),
  import: (
    <Frame title="Import">
      <Mark n={1} inline className="p-1"><Chips items={['Zerodha', 'Groww', 'INDmoney', 'Upstox', 'Other file']} /></Mark>
      <div className="mt-5"><Mark n={2} className="bg-surface flex flex-col items-center justify-center h-16 gap-1 border border-dashed border-line"><FileUp size={16} className="text-muted" /><span className="text-[10px] text-muted">Drop your export here, or click to browse</span></Mark></div>
      <div className="mt-5"><Mark n={3} className="px-2 bg-surface"><Row a="HDFC Bank" b="Equity · matched from your headers" c="Ready" /><Row a="Unknown row" b="Asset class not found" c="Fix" down /></Mark></div>
      <div className="mt-5 flex justify-end"><Mark n={4} inline className="px-3 py-1.5 bg-brand-600 text-white text-[12px] font-semibold">Save assets</Mark></div>
    </Frame>
  ),
  watchlist: (
    <Frame title="Watchlist">
      <Mark n={1} inline className="p-1"><Chips items={['ALL WATCHLISTS', 'IT STOCKS', 'DIVIDEND']} /></Mark>
      <div className="mt-5"><Mark n={2} className="px-2 bg-surface"><Row a="TCS" b="₹ 3,912" c="+1.2%" flag="≥ 4,000" /><Row a="Infosys" b="₹ 1,548" c="-0.4%" down /></Mark></div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface"><p className="text-[10px] text-muted">Note: wait for results in January</p></Mark></div>
    </Frame>
  ),
  auratoday: (
    <Frame title="Aura Today">
      <Mark n={1} inline className="p-1"><Chips items={['All', 'My holdings', 'Market', 'Saved 2']} /></Mark>
      <div className="mt-5">
        <Mark n={2} className="p-2.5 bg-surface">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1"><p className="text-[11px] font-semibold text-ink">TCS announces Q3 results date</p><div className="mt-1.5"><Line w="w-2/3" /></div></div>
            <Bookmark size={15} className="shrink-0 text-primary-ink" fill="currentColor" />
          </div>
        </Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface"><p className="text-[10px] text-muted">Sunday 6 pm: the weekly list clears. Saved news stays.</p></Mark></div>
    </Frame>
  ),
  valuation: (
    <Frame title="X/2 · X/3 valuation">
      <Mark n={1} className="px-3 py-2 bg-surface flex items-center justify-between text-[11px] text-muted"><span>Search a stock, e.g. TCS</span><span className="font-semibold text-brand-600 dark:text-brand-400">Get valuation</span></Mark>
      <div className="mt-5">
        <Mark n={2} className="p-2 bg-surface">
          <div className="relative h-3 rounded-full overflow-hidden flex"><span className="flex-1" style={{ background: '#a8571c' }} /><span className="flex-1" style={{ background: '#0b8a6a' }} /><span className="flex-1" style={{ background: '#2b5fd9' }} /><span className="absolute top-0 bottom-0 left-[58%] w-0.5 bg-white" /></div>
          <div className="flex justify-between text-[10px] text-muted mt-1"><span>X/3</span><span>X/2</span><span>X</span></div>
        </Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-amber-50 dark:bg-amber-500/10"><p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">Things to check</p><Line w="w-3/4" /></Mark></div>
    </Frame>
  ),
  calculators: (
    <Frame title="Calculators">
      <Mark n={1} inline className="p-1"><Chips items={['XIRR', 'SIP', 'Lumpsum', 'Phased', 'CAGR', 'EMI']} active={1} /></Mark>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Mark n={2} className="p-2 bg-surface space-y-2"><Line /><Line w="w-4/5" /><Line w="w-3/5" /></Mark>
        <Mark n={3} className="p-2 bg-surface"><Trend h="h-16" /></Mark>
      </div>
    </Frame>
  ),
  indices: (
    <Frame title="All indices">
      <Mark n={1} inline className="p-1"><Chips items={['Indian Indices', 'Global Indices']} /></Mark>
      <div className="mt-5"><Mark n={2} className="px-2 bg-surface"><Row a="Nifty 50" b="Live level" c="+0.6%" /><Row a="Sensex" b="Live level" c="+0.5%" /><Row a="Bank Nifty" b="Live level" c="-0.2%" down /></Mark></div>
      <div className="mt-5 flex justify-end"><Mark n={3} className="h-8 w-8 rounded-lg border border-line bg-surface flex items-center justify-center"><Globe size={16} className="text-muted" /></Mark></div>
    </Frame>
  ),
  settings: (
    <Frame title="Settings">
      <div className="grid grid-cols-2 gap-3">
        <Mark n={1} className="px-2 bg-surface">
          {['Basic details', 'Reports', 'Change password', 'Change Aurafin pincode', 'Preferences'].map((t) => <div key={t} className="py-1.5 border-b border-line-soft last:border-0 text-[11px] text-ink">{t}</div>)}
        </Mark>
        <Mark n={2} className="px-2 bg-surface">
          {['Notifications', 'Profiles', 'Shared access', 'Data', 'Shortcuts'].map((t) => <div key={t} className="py-1.5 border-b border-line-soft last:border-0 text-[11px] text-ink">{t}</div>)}
        </Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface flex items-center justify-between"><span className="text-[11px] text-ink">Export portfolio as PDF</span><span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">Export</span></Mark></div>
      <div className="mt-5"><Mark n={4} className="p-2 bg-surface flex items-center justify-between"><span className="text-[11px] text-ink">New version</span><span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">Check</span></Mark></div>
    </Frame>
  ),
  notifications: (
    <Frame title="Notifications">
      <div className="flex justify-end pr-2">
        <Mark n={1} className="p-1.5 relative"><Bell size={18} className="text-muted" /><span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-red-500" /></Mark>
      </div>
      <div className="mt-6">
        <Mark n={2} className="px-2 bg-surface"><Row a="TCS reached ₹ 4,000" b="Price alert" c="Now" flag="≥ 4,000" /><Row a="Nifty 50 fell 1%" b="Index move" c="9:40" down /></Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface flex items-center justify-between"><span className="text-[11px] text-ink">Turn on pop-up notifications</span><span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">Turn on</span></Mark></div>
      <div className="mt-5"><Mark n={4} className="p-2 bg-surface"><p className="text-[10px] text-muted">Quiet hours (IST)</p><Line w="w-1/2" /></Mark></div>
    </Frame>
  ),
  sharing: (
    <Frame title="Settings › Shared access">
      <Mark n={1} className="p-2 bg-surface flex items-center gap-2"><Share2 size={14} className="text-muted" /><span className="text-[11px] text-muted truncate">aurafin.app/share/xxxxxxxx</span></Mark>
      <div className="mt-5 flex justify-end"><Mark n={2} inline className="px-3 py-1.5 bg-brand-600 text-white text-[12px] font-semibold">Copy link</Mark></div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface flex gap-4 text-[11px]"><span className="text-brand-600 dark:text-brand-400">Preview</span><span className="text-ink-2">Create a new link</span><span className="text-red-600 dark:text-red-400">Stop sharing</span></Mark></div>
      <div className="mt-5"><Mark n={4} className="p-2 bg-surface flex items-center justify-between"><span className="flex items-center gap-1.5 text-[11px] text-ink"><Eye size={13} className="text-muted" />View only</span><span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">Refresh</span></Mark></div>
    </Frame>
  ),
  lock: (
    <Frame title="App lock">
      <p className="text-center text-[11px] text-muted">Enter your 4-digit PIN</p>
      <div className="mt-3 flex justify-center">
        <Mark n={1} className="flex gap-2 px-3 py-2">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-3 w-3 rounded-full ${i < 2 ? 'bg-brand-600' : 'bg-line'}`} />)}</Mark>
      </div>
      <div className="mt-5 mx-auto w-40">
        <Mark n={2} className="grid grid-cols-3 gap-1.5 p-1.5">{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <span key={d} className="rounded-lg border border-line bg-surface py-1 text-center text-[11px] text-ink-2">{d}</span>)}</Mark>
      </div>
      <div className="mt-5 flex justify-center"><Mark n={3} inline className="px-3 py-1.5 text-[11px] font-medium text-brand-600 dark:text-brand-400">Forgot PIN?</Mark></div>
      <div className="mt-5 flex justify-center"><Mark n={4} inline className="px-3 py-1.5 flex items-center gap-1.5 text-[11px] text-ink"><ShieldCheck size={13} className="text-brand-600" />App Lock is enabled</Mark></div>
    </Frame>
  ),
};

/* ───────────── Content ───────────── */

interface Guide {
  id: string;
  title: string;
  icon: ReactNode;
  path?: string;
  group: string;
  summary: string;
  notes: { title: string; text: string }[]; // one per numbered circle, in order
  advanced: string[];
}

const GROUPS = ['Getting around', 'Your portfolio', 'Money and planning', 'Market tools', 'Settings, sharing and security'] as const;

const guides: Guide[] = [
  /* ── Getting around ── */
  {
    id: 'account', group: GROUPS[0], title: 'Account menu', icon: <CircleUserRound size={16} />,
    summary: "Your menu, top right (⋮ on phone).",
    notes: [
      { title: "Profile", text: "Your name and photo" },
      { title: "Tutorial", text: "This guide" },
      { title: "Dark mode", text: "Light or dark" },
      { title: "Log out", text: "Your data stays saved" },
    ],
    advanced: ["A dot on ⋮ means an update is ready"],
  },
  {
    id: 'topbar', group: GROUPS[0], title: 'Top bar: Search, Add, eye and bell', icon: <Search size={16} />,
    summary: "Tools on every page.",
    notes: [
      { title: "Search", text: "Find stocks or assets" },
      { title: "Add (+)", text: "Log something fast" },
      { title: "Eye", text: "Hide or show amounts" },
      { title: "Bell", text: "Your alerts" },
      { title: "Quick add", text: "Expense, income, asset and more" },
    ],
    advanced: ["On phone, the eye is in the bottom bar"],
  },
  {
    id: 'bottombar', group: GROUPS[0], title: 'Bottom bar and More menu', icon: <Smartphone size={16} />,
    summary: "Your main pages on phone.",
    notes: [
      { title: "Swipe up", text: "Opens More" },
      { title: "Bar", text: "Overview, Wealth, Note, Settings" },
      { title: "Start here", text: "Begin the swipe on the bar" },
    ],
    advanced: ["Tap a tab again to refresh"],
  },
  {
    id: 'profiles', group: GROUPS[0], title: 'Family profiles', icon: <Users size={16} />,
    summary: "Keep family money separate.",
    notes: [
      { title: "Avatars", text: "Tap to switch" },
      { title: "View", text: "One person or all" },
      { title: "Set up", text: "Settings › Profiles, up to 5" },
    ],
    advanced: ["Default profile opens first"],
  },

  /* ── Your portfolio ── */
  {
    id: 'overview', group: GROUPS[1], title: 'Overview', icon: <LayoutDashboard size={16} />, path: '/',
    summary: "Your home screen.",
    notes: [
      { title: "Net worth", text: "Own minus owe" },
      { title: "Returns", text: "Invested, profit and XIRR" },
      { title: "Money at work", text: "Today, week, month" },
      { title: "More", text: "Charts, goals, top holdings" },
    ],
    advanced: ["Phone shortcuts: Performance, Accounts, Goals, Report"],
  },
  {
    id: 'wealth', group: GROUPS[1], title: 'Wealth', icon: <Gem size={16} />, path: '/wealth',
    summary: "All you own and owe.",
    notes: [
      { title: "Tabs", text: "Swipe sideways to switch" },
      { title: "Chart", text: "Your asset mix" },
      { title: "Holdings", text: "Value and return" },
      { title: "Filters", text: "Narrow the list" },
      { title: "Add", text: "New asset or loan" },
    ],
    advanced: ["Long press a holding to move it", "Weekly AVG and IPO have their own tabs"],
  },
  {
    id: 'holding', group: GROUPS[1], title: 'Holding details (Buy, Sell, Dividend)', icon: <TrendingUp size={16} />,
    summary: "Tap any holding to open it.",
    notes: [
      { title: "Stock", text: "Live price" },
      { title: "Actions", text: "Buy, Sell or Dividend" },
      { title: "Chart", text: "Slide to read" },
      { title: "Your numbers", text: "Returns and history" },
    ],
    advanced: ["Sale money can go to your bank account"],
  },
  {
    id: 'score', group: GROUPS[1], title: 'Portfolio score', icon: <ShieldCheck size={16} />, path: '/wealth?tab=allocation',
    summary: "Rates your stocks out of 100.",
    notes: [
      { title: "Score", text: "Higher is better" },
      { title: "Checks", text: "What is measured" },
      { title: "Fix", text: "What to trim or add" },
      { title: "Report", text: "Full details" },
    ],
    advanced: ["A guide, not advice to sell"],
  },
  {
    id: 'trades', group: GROUPS[1], title: 'Wealth › Trades', icon: <TrendingUp size={16} />, path: '/wealth?tab=trades',
    summary: "Your buys and sells.",
    notes: [
      { title: "Period", text: "Pick the dates" },
      { title: "Summary", text: "Count and profit" },
      { title: "List", text: "Grouped by day" },
    ],
    advanced: ["Add trades from a holding"],
  },
  {
    id: 'analytics', group: GROUPS[1], title: 'Wealth › Analytics', icon: <PieChart size={16} />, path: '/wealth?tab=analytics',
    summary: "Deeper tools.",
    notes: [
      { title: "Tabs", text: "Allocation, Risk, Tax and more" },
      { title: "Projection", text: "Possible future value" },
      { title: "Tax loss", text: "Losses you can book" },
      { title: "Long-term", text: "Lots turning long-term soon" },
    ],
    advanced: ["Estimates only, not advice"],
  },
  {
    id: 'performance', group: GROUPS[1], title: 'Performance', icon: <LineChart size={16} />, path: '/wealth/performance',
    summary: "Your profit and loss.",
    notes: [
      { title: "Type", text: "Stocks, funds, gold" },
      { title: "Status", text: "Active or sold" },
      { title: "Period", text: "Today to all time" },
      { title: "Holdings", text: "Invested vs value" },
    ],
    advanced: ["Ctrl+P opens it"],
  },

  /* ── Money and planning ── */
  {
    id: 'money', group: GROUPS[2], title: 'Money', icon: <Wallet size={16} />, path: '/transactions',
    summary: "Income and spending.",
    notes: [
      { title: "Tabs", text: "Transactions, Budget, Accounts, Insights" },
      { title: "List", text: "Green in, red out" },
      { title: "Add", text: "Log money" },
    ],
    advanced: ["Add accounts first", "Swipe sideways to switch tabs"],
  },
  {
    id: 'essentials', group: GROUPS[2], title: 'Essentials', icon: <Target size={16} />, path: '/essentials',
    summary: "Health check and goals.",
    notes: [
      { title: "Tabs", text: "Health and Goals" },
      { title: "Details", text: "Age, income, expense" },
      { title: "Score", text: "Your money health" },
      { title: "Checks", text: "Emergency fund, debt" },
    ],
    advanced: ["Swipe sideways to switch tabs"],
  },
  {
    id: 'import', group: GROUPS[2], title: 'Import', icon: <FileUp size={16} />, path: '/import',
    summary: "Add many assets at once.",
    notes: [
      { title: "Source", text: "Pick your broker" },
      { title: "Upload", text: "CSV or Excel" },
      { title: "Review", text: "Fix or skip rows" },
      { title: "Save", text: "Add to Wealth" },
    ],
    advanced: ["Nothing saves until you tap Save"],
  },

  /* ── Market tools ── */
  {
    id: 'watchlist', group: GROUPS[3], title: 'Watchlist', icon: <Bookmark size={16} />, path: '/watchlist',
    summary: "Follow stocks you don't own.",
    notes: [
      { title: "Lists", text: "Group your stocks" },
      { title: "Prices", text: "Trend and alerts" },
      { title: "Notes", text: "Why you saved it" },
    ],
    advanced: ["≥ means rises to, ≤ means falls to"],
  },
  {
    id: 'auratoday', group: GROUPS[3], title: 'Aura Today (news)', icon: <Newspaper size={16} />, path: '/aura-today',
    summary: "This week's market news.",
    notes: [
      { title: "Tabs", text: "All, yours, market, saved" },
      { title: "Save", text: "Tap the bookmark" },
      { title: "Weekly clear", text: "Sunday 6 pm" },
    ],
    advanced: ["Saved news stays on this device"],
  },
  {
    id: 'valuation', group: GROUPS[3], title: 'Valuation (X/2 · X/3)', icon: <ValuationIcon size={16} />, path: '/valuation',
    summary: "Is a stock cheap or costly?",
    notes: [
      { title: "Search", text: "Pick, then Get valuation" },
      { title: "Levels", text: "X, X/2 and X/3" },
      { title: "Check", text: "When to be careful" },
    ],
    advanced: ["Not a buy or sell signal"],
  },
  {
    id: 'calculators', group: GROUPS[3], title: 'Calculators', icon: <Calculator size={16} />, path: '/calculators',
    summary: "Plan with numbers.",
    notes: [
      { title: "Pick", text: "SIP, EMI, FD and more" },
      { title: "Inputs", text: "Change the values" },
      { title: "Chart", text: "See the growth" },
    ],
    advanced: ["XIRR and Retirement are here too"],
  },
  {
    id: 'indices', group: GROUPS[3], title: 'All indices', icon: <Globe size={16} />, path: '/indices',
    summary: "Live market levels.",
    notes: [
      { title: "Tabs", text: "India and World" },
      { title: "List", text: "Level and change" },
      { title: "Open", text: "Globe icon on laptop" },
    ],
    advanced: ["Works on shared links too"],
  },

  /* ── Settings, sharing and security ── */
  {
    id: 'settings', group: GROUPS[4], title: 'Settings', icon: <SettingsIcon size={16} />, path: '/settings',
    summary: "Your account and app.",
    notes: [
      { title: "Account", text: "Details and security" },
      { title: "Data", text: "Profiles, sharing, backup" },
      { title: "Reports", text: "Export a PDF" },
      { title: "Update", text: "Get the new version" },
    ],
    advanced: ["Back up before deleting data"],
  },
  {
    id: 'notifications', group: GROUPS[4], title: 'Notifications and alerts', icon: <Bell size={16} />,
    summary: "Price and market alerts.",
    notes: [
      { title: "Bell", text: "A dot means new" },
      { title: "Alerts", text: "Prices and market moves" },
      { title: "Pop-ups", text: "Alerts when app is closed" },
      { title: "Choose", text: "Timings and quiet hours" },
    ],
    advanced: ["Weekly email: turn on in Settings"],
  },
  {
    id: 'sharing', group: GROUPS[4], title: 'Shared access (view-only link)', icon: <Share2 size={16} />,
    summary: "Let someone view, not edit.",
    notes: [
      { title: "Create", text: "Settings › Shared access" },
      { title: "Copy", text: "Send the link" },
      { title: "Manage", text: "Preview, replace or stop" },
      { title: "View only", text: "They can't change anything" },
    ],
    advanced: ["Anyone with the link can view it"],
  },
  {
    id: 'lock', group: GROUPS[4], title: 'App lock (PIN)', icon: <Lock size={16} />,
    summary: "Protect the app with a PIN.",
    notes: [
      { title: "PIN", text: "Enter 4 digits" },
      { title: "Keypad", text: "Tap or type" },
      { title: "Forgot PIN?", text: "Code sent to email" },
      { title: "Turn on", text: "Settings › App Lock" },
    ],
    advanced: ["Lock button on phone locks anytime"],
  },
];

const QUICK_START = [
  { t: "Add assets", d: "Tap + or use Import." },
  { t: "Add loans", d: "Tap + then Liability." },
  { t: "Add accounts", d: "Money › Accounts." },
  { t: "Check your score", d: "Wealth › Allocation." },
  { t: "Stay safe", d: "Set an App Lock PIN." },
];

const NEW_IN_V2 = [
  "Overview shortcuts: Performance, Accounts, Goals, Report",
  "Smoother swiping between tabs",
  "Fewer stutters while prices update",
  "Full app preview on the demo screen",
  "Cleaner loading when you log in",
];

/* ───────────── Page ───────────── */

export default function Tutorial() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      !q
        ? guides
        : guides.filter((g) =>
            [g.title, g.summary, ...g.notes.flatMap((n) => [n.title, n.text]), ...g.advanced].join(' ').toLowerCase().includes(q)
          ),
    [q]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Tutorial"
        description={<>Aurafin v{APP_VERSION}: quick and simple guide.</>}
        actions={<Button onClick={() => navigate('/wealth')}>Add your first asset</Button>}
      />

      <section aria-labelledby="start" className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <h2 id="start" className="text-base font-semibold text-ink">Start here</h2>
          <ol className="mt-3 space-y-2.5">
            {QUICK_START.map((s, i) => (
              <li key={s.t} className="flex gap-3">
                <span className="h-[22px] w-[22px] rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink">{s.t}</p>
                  <p className="text-[13px] text-ink-2 leading-relaxed">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <h2 className="text-base font-semibold text-ink">New in v{APP_VERSION}</h2>
          <ul className="mt-3 space-y-1.5">
            {NEW_IN_V2.map((n) => (
              <li key={n} className="text-[13px] text-ink-2 leading-relaxed pl-3.5 relative before:absolute before:left-0 before:top-[0.6em] before:h-1 before:w-1 before:rounded-full before:bg-brand-600">{n}</li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="jump" className="space-y-0">
        <h2 id="jump" className="sr-only">Find a screen</h2>
        <div className="relative mb-2">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What do you want to do? e.g. news, sell, PIN, share"
            aria-label="Search the tutorial"
            className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-9 text-[14px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-ink">
              <X size={15} />
            </button>
          )}
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {shown.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-ink-2 hover:bg-surface-hover">
              <span className="text-brand-600 dark:text-brand-400">{g.icon}</span>{g.title.split(' (')[0]}
            </a>
          ))}
        </div>
      </section>

      <section aria-labelledby="pages">
        <div className="space-y-5 min-w-0">
          <h2 id="pages" className="text-lg font-semibold tracking-tight text-ink">Screen guides</h2>
          {q && <p className="text-[13px] text-muted">{shown.length ? `${shown.length} ${shown.length === 1 ? 'screen matches' : 'screens match'} \u201c${query.trim()}\u201d` : `Nothing matches \u201c${query.trim()}\u201d. Try a simpler word like news, sell or PIN.`}</p>}
          {GROUPS.filter((group) => shown.some((g) => g.group === group)).map((group) => (
            <div key={group} className="space-y-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted pt-2">{group}</h3>
              {shown.filter((g) => g.group === group).map((g) => (
                <Card key={g.id} id={g.id} className="scroll-mt-20">
                  <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
                    <div className="min-w-0">{pictures[g.id]}</div>
                    <div className="min-w-0">
                      <h4 className="flex items-center gap-2 text-base font-semibold text-ink"><span className="text-brand-600 dark:text-brand-400">{g.icon}</span>{g.title}</h4>
                      <p className="text-sm text-muted mt-1.5 leading-relaxed">{g.summary}</p>
                      <ol className="mt-4 space-y-3">
                        {g.notes.map((n, i) => (
                          <li key={n.title} className="flex gap-3">
                            <span className="h-[22px] w-[22px] rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-ink">{n.title}</p>
                              <p className="text-[13px] text-ink-2 leading-relaxed">{n.text}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                      <details className="group mt-4 rounded-xl bg-brand-50 dark:bg-brand-500/10 p-3.5" open={!!q}>
                        <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-semibold text-brand-800 dark:text-brand-300 [&::-webkit-details-marker]:hidden">
                          Tips ({g.advanced.length})
                          <ChevronUp size={15} className="transition-transform group-[:not([open])]:rotate-180" aria-hidden />
                        </summary>
                        <ul className="mt-1.5 space-y-1.5">
                          {g.advanced.map((a) => (
                            <li key={a} className="text-[13px] text-ink-2 leading-relaxed pl-3.5 relative before:absolute before:left-0 before:top-[0.6em] before:h-1 before:w-1 before:rounded-full before:bg-brand-600">{a}</li>
                          ))}
                        </ul>
                      </details>
                      {g.path && <div className="mt-4"><Button variant="secondary" size="sm" onClick={() => navigate(g.path!)}>Try it: open {g.title.split(' (')[0].split(':')[0]}</Button></div>}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="phone" className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 id="phone" className="flex items-center gap-2 text-base font-semibold text-ink"><Smartphone size={17} className="text-brand-600 dark:text-brand-400" />On your phone</h2>
          <ul className="mt-3 space-y-2 text-[13px] text-ink-2 leading-relaxed">
            <li>Swipe sideways to change tabs.</li>
            <li>Swipe up on the bottom bar for more pages.</li>
            <li>Pull down to refresh.</li>
            <li>Slide on a chart to read it.</li>
          </ul>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink"><Lock size={17} className="text-brand-600 dark:text-brand-400" />Privacy and security</h2>
          <ul className="mt-3 space-y-2 text-[13px] text-ink-2 leading-relaxed">
            <li>Eye: hide all amounts.</li>
            <li>App Lock: protect with a PIN.</li>
            <li>Sharing: view only, stop anytime.</li>
            <li>Backup: Settings › Data.</li>
          </ul>
        </Card>
      </section>

      <section aria-labelledby="keys">
        <h2 id="keys" className="text-lg font-semibold tracking-tight text-ink mb-3">Keyboard shortcuts</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <Card key={group.title} padding="none">
              <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">{group.title}</h3>
              <ul>
                {group.items.map((it) => (
                  <li key={it.label} className="flex items-center justify-between gap-3 px-5 py-2.5 border-t border-line-soft">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink">{it.label}</p>
                      <p className="text-xs text-muted">{it.description}</p>
                    </div>
                    <span className="flex gap-1 shrink-0">
                      {it.keys.map((k) => <kbd key={k} className="px-1.5 py-0.5 rounded-md border border-line bg-surface-muted text-[11px] font-medium text-ink-2">{k}</kbd>)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>

      <Card className="text-center">
        <h2 className="text-base font-semibold text-ink">Still stuck?</h2>
        <p className="text-sm text-muted mt-1">Tell us what confused you and we will make it clearer.</p>
        <div className="mt-3 flex justify-center gap-2 flex-wrap">
          <Button variant="secondary" onClick={() => navigate('/feedback')}>Send feedback</Button>
          <Button variant="secondary" onClick={() => navigate('/whats-new')}>See what is new</Button>
        </div>
      </Card>
    </div>
  );
}
