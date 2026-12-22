import { useNavigate } from 'react-router-dom';
import {
  Activity, Bell, ChevronUp, Hand, Bookmark, BookOpen, Calculator, CircleUserRound, Eye, EyeOff, FileUp, Gem, Globe, LayoutDashboard,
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
          {['Watchlist', 'Performance', 'Money', 'Essentials', 'Import', 'Calculators'].map((t) => (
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
      <Mark n={1} inline className="p-1"><Chips items={['Assets', 'Liabilities', 'Performance', 'Trades', 'Net worth', 'Allocation', 'Analytics']} /></Mark>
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
      <Mark n={1} inline className="p-1"><Chips items={['Allocation', 'Risk', 'Tax', 'Projection', 'Calendar', 'IPO']} active={3} /></Mark>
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
  volume: (
    <Frame title="High volume">
      <Mark n={1} inline className="p-1"><Chips items={['All', 'Gainers', 'Losers', '2× spikes', 'Saved']} /></Mark>
      <div className="mt-5"><Mark n={2} inline className="p-1"><Chips items={['Volume', 'Value', '% change', 'Spike', 'Price']} /></Mark></div>
      <div className="mt-5"><Mark n={3} className="px-2 bg-surface"><Row a="Yes Bank" b="3.2× usual volume" c="+4.1%" /><Row a="IDEA" b="2.6× usual volume" c="+1.9%" /><Row a="BEL" b="2.1× usual volume" c="-0.7%" down /></Mark></div>
    </Frame>
  ),
  swing: (
    <Frame title="Swing scanner">
      <div className="flex gap-2 flex-wrap">
        <Mark n={1} inline className="p-1"><Chips items={['Nifty 50', 'Nifty 200', 'Nifty 500']} active={1} /></Mark>
        <Mark n={2} inline className="p-1"><Chips items={['Setups', 'Breakout', 'Pullback', 'Bounce']} /></Mark>
      </div>
      <div className="mt-5"><Mark n={3} className="p-2 bg-surface flex items-center justify-between"><span className="text-[12px] font-semibold text-ink">Sample stock</span><span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">Score 78 · RSI 62</span></Mark></div>
      <div className="mt-5"><Mark n={4} className="grid grid-cols-3 gap-1.5 p-1.5"><Tile label="Entry" value="₹ 410" /><Tile label="Stop" value="₹ 392" tone="down" /><Tile label="Target" value="₹ 452" tone="up" /></Mark></div>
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
    summary: 'Your profile menu, at the top right of the screen. On a phone, tap the ⋮ button instead.',
    notes: [
      { title: 'Your profile', text: 'Shows the name and photo from your account. Change them in Settings under Basic details.' },
      { title: 'Tutorial', text: 'Opens this guide again whenever you need it.' },
      { title: 'Dark mode', text: 'Switches the whole app between light and dark. Once it is on, this button turns into Light mode.' },
      { title: 'Log out', text: 'Logs you out straight away, with no extra confirmation. Everything stays saved in your account.' },
    ],
    advanced: ['The menu closes by itself when you scroll or click outside it.', 'If logging out fails (for example you are offline), the app tells you and keeps you logged in.', 'A small dot on the ⋮ button means a new version is waiting. Install it from Settings, under New version.'],
  },
  {
    id: 'topbar', group: GROUPS[0], title: 'Top bar: Search, Add, eye and bell', icon: <Search size={16} />,
    summary: 'The row of tools that stays with you on every page. On a laptop the live market indices run along the left of it.',
    notes: [
      { title: 'Search', text: 'Search Aurafin for a stock, fund or one of your own assets. Press Ctrl+K from anywhere, and again to close it. Recent searches follow your account to your other devices.' },
      { title: 'Add (+)', text: 'The green + opens the quick-add menu so you can log something without leaving the page you are on. Shortcut for a new asset: Ctrl+A.' },
      { title: 'Eye', text: 'Hides or shows every amount in the app. Press Ctrl+M to switch it fast. Hidden amounts show as dots.' },
      { title: 'Bell', text: 'Your notifications: price alerts, market summaries and budget alerts. Alt+N opens and closes it.' },
      { title: 'Quick-add choices', text: 'Expense, Income, Transfer, Asset, Liability and Snapshot. Snapshot saves today\'s net worth so your history chart has a point for today.' },
    ],
    advanced: [
      'On a phone the eye moves to the middle of the bottom bar, and the Search, Bell, + and ⋮ buttons stay in the top bar.',
      'A moving strip of market indices sits just under the top bar on phones. On a laptop, the globe button beside the indices opens All indices.',
      'Ctrl+Shift+S saves a net worth snapshot from any page.',
      'Esc closes search, notifications or any open pop-up.',
    ],
  },
  {
    id: 'bottombar', group: GROUPS[0], title: 'Bottom bar and More menu', icon: <Smartphone size={16} />,
    summary: 'On a phone, the bottom bar holds your main pages. The rest of the app is in the More menu, which has no button: you swipe up to open it.',
    notes: [
      { title: 'Swipe up', text: 'Put your finger on the bottom bar (or on the eye button or the strip beside it) and slide it upward. The More menu slides up from the bottom, on every page.' },
      { title: 'The bar', text: 'Overview, Wealth, Note and Settings are always one tap away. The raised eye in the middle shows or hides every amount. To add an asset, a transaction and more, tap the green + in the top bar.' },
      { title: 'Start on the bar', text: 'The swipe only works when your finger starts on the bar. A swipe that starts higher up just scrolls the page.' },
    ],
    advanced: [
      'More holds Valuation, Watchlist, Performance, Money, Essentials, Import, High volume, Swing scan and Calculators.',
      'Close the More menu with the X, by swiping it down, or with your phone\'s back button.',
      'The bar is hidden only while the keyboard is open, so it never disappears when you are not typing.',
      'Tap a tab while you are inside a holding or an edit screen to go back to that tab\'s first page. Tap it again there to refresh.',
    ],
  },
  {
    id: 'profiles', group: GROUPS[0], title: 'Family profiles', icon: <Users size={16} />,
    summary: 'Keep each family member\'s money separate, or look at everyone together. Each profile has its own assets, liabilities, transactions and goals.',
    notes: [
      { title: 'Profile avatars', text: 'On a phone they sit on the Overview title. On a laptop the profile selector is at the top of the sidebar. Tap one to switch.' },
      { title: 'Choose a view', text: 'Pick All profiles to see the whole household added together, or pick one person to see only their numbers. Manage profiles is the last item.' },
      { title: 'Set up in Settings', text: 'In Settings under Profiles you can add up to 5 profiles, give each a photo and colour, drag them into order, and mark one as Default.' },
    ],
    advanced: [
      'The Default profile is the one Aurafin opens to each time you start the app fresh. A simple refresh keeps the profile you were on.',
      'If some of your older data is not assigned to anyone, Settings shows a notice. Use Claim this data on the profile it belongs to.',
      'Joint or family items that should stay shared: tap Keep in common on the item (or Keep all in common). They show only in All profiles, the notice stops counting them, and Claim this data never moves them. Undo them any time from the Common data box.',
      'Net worth over time is kept per profile, so each person gets their own history chart.',
      'To let someone look without giving them control, use Shared access instead of a profile.',
    ],
  },

  /* ── Your portfolio ── */
  {
    id: 'overview', group: GROUPS[1], title: 'Overview', icon: <LayoutDashboard size={16} />, path: '/',
    summary: 'Your home screen: net worth first, then sections that summarise everything else.',
    notes: [
      { title: 'Net worth card', text: 'Everything you own minus everything you owe, in your base currency, with live prices. Switch the change between 1D, 1W, 1M and 1Y. The small arrow beside Net worth includes investments you have already sold.' },
      { title: 'Invested, Profit / loss and XIRR', text: 'What you put in, what it has earned, and your yearly return. On a phone, tap the one-line Portfolio score to reveal XIRR.' },
      { title: 'Money at work', text: 'How much your portfolio moved today, this week and this month. During market hours it also shows the average rupees it earns or loses every second.' },
      { title: 'Sections', text: 'Live gold price, Net worth over time (3M, 6M, 1Y or All), Asset allocation, Income & expenses, Goals, Recent transactions and Top holdings.' },
    ],
    advanced: [
      'On a phone, a row of four shortcuts sits under the net worth card: Add, Buy, Goals and Report.',
      'The gold card shows 22K and 24K per gram and per 10 g. It is a spot-rate estimate, not a jeweller\'s quote. You can adjust the rate in Settings under Preferences.',
      'Net worth over time starts empty and fills in as the app records your net worth, so a new account shows "No history yet".',
      'A section that says "No assets yet" or "No goals yet" is waiting for data from the page named in its message.',
      'Press Ctrl+O from anywhere to jump back here.',
    ],
  },
  {
    id: 'wealth', group: GROUPS[1], title: 'Wealth', icon: <Gem size={16} />, path: '/wealth',
    summary: 'Everything you own and owe, in seven tabs.',
    notes: [
      { title: 'Tabs', text: 'Assets, Liabilities, Performance, Trades, Net worth, Allocation and Analytics. Your tab is kept in the address, so a refresh keeps you in place.' },
      { title: 'Allocation chart', text: 'How your wealth is split across asset classes. Tap Equity to break it into Direct stock, ETF and SIP.' },
      { title: 'Holdings', text: 'Each row shows current value, what you invested and your return. Choose whether columns show returns, market price with the 1-day change, or current value with invested.' },
      { title: 'Advanced filters', text: 'Narrow the list by In profit, In loss or Break-even, Up today or Down today, Short-term or Long-term, currency, sector and account.' },
      { title: 'Add', text: 'Starts the Add asset flow. Shortcut: Ctrl+A. Free accounts can track up to 30 assets.' },
    ],
    advanced: [
      'Sort holdings by Recently bought, Current value, Returns %, Day change % or Stock name.',
      'Assets can be in different currencies, and include stocks, mutual funds, gold, EPF, PPF, property and deposits.',
      'Tap a holding to open its Holding details, where you record buys, sells and dividends. The Tax tab uses these lots to build your capital-gains report.',
      'Property assets track area, ownership share, value per sq ft, rent and growth per year.',
      'Alt+W jumps to Wealth, Ctrl+F jumps to the Search assets box, and Ctrl+Shift+S saves a net worth snapshot.',
    ],
  },
  {
    id: 'holding', group: GROUPS[1], title: 'Holding details (Buy, Sell, Dividend)', icon: <TrendingUp size={16} />,
    summary: 'Tap any stock, ETF or fund in Wealth to see it like a broker app, and record what you do with it.',
    notes: [
      { title: 'The stock', text: 'Name, exchange, live price and today\'s move. Tap the arrow to open the full stock page.' },
      { title: 'Buy, Sell, Dividend', text: 'Buy opens the edit form with a new purchase ready. Sell asks for quantity (with 25%, 50%, 75% and Sell all shortcuts), price, brokerage and the account to credit. Dividend takes an amount or a per-share figure, with optional TDS. The keyboard opens only when you tap a box.' },
      { title: 'Price chart', text: 'The stock\'s own price for 1D, 1M or 1Y. Press or slide along it to read values; they hide again when you lift your finger. It stays visible even when the eye hides your amounts.' },
      { title: 'Your numbers', text: 'Current value, invested amount, unrealised and 1-day returns, XIRR, a lot-by-lot breakdown and your order history.' },
    ],
    advanced: [
      'Profit / loss on a sale is worked out for you from the average cost. You can still edit it.',
      'Sells and dividends can be credited into one of your bank or cash accounts.',
      'The holding page also shows how big this position is compared with the 5% single-stock limit used by the Portfolio score.',
      'Everything you record here feeds Trades, Performance and the Tax tab.',
    ],
  },
  {
    id: 'score', group: GROUPS[1], title: 'Portfolio score', icon: <ShieldCheck size={16} />, path: '/wealth?tab=allocation',
    summary: 'A score out of 100 for your stocks and ETFs, with plain suggestions on what to trim or add. Find it in Wealth under Allocation. On a phone, a one-line version sits on the Overview.',
    notes: [
      { title: 'The score', text: 'From Very poor (under 30) through Poor, Average, Good and Excellent (90 and above). It is worked out only from your own holdings at today\'s value.' },
      { title: 'The checks', text: 'Single stock max 5%, Capital allocation across large, mid and small caps, Basic and Major sector ranges, other sectors, whether each stock is one the app can analyse, and Potential stocks (holdings far below what you paid).' },
      { title: 'Findings', text: 'Each check lists what is off and what to do about it, such as "Trim" or "Add" with a rupee amount.' },
      { title: 'View full report', text: 'Opens the whole write-up with each check\'s points, so you can read or share it.' },
    ],
    advanced: [
      'A check with nothing to measure, for example no stocks yet, is left out and the rest are scaled up to 100.',
      'Sector and size ranges are targets you can change from Sector allocation, so the score reflects your own plan.',
      'Treat the score as a prompt to look, not an order to sell. Selling can trigger tax.',
    ],
  },
  {
    id: 'trades', group: GROUPS[1], title: 'Wealth › Trades', icon: <TrendingUp size={16} />, path: '/wealth?tab=trades',
    summary: 'Every buy and sell you have recorded, by day.',
    notes: [
      { title: 'Period', text: 'Today, Yesterday, 7 days, 30 days, or Custom to pick any From and To date.' },
      { title: 'Summary', text: 'How many buys and sells, and the profit or loss you realised in that period.' },
      { title: 'Trade list', text: 'Each trade with quantity, price and result, grouped by date.' },
    ],
    advanced: ['Trades appear when you add a buy or sell on a holding, dated inside the period.', 'The Buy shortcut on the phone Overview opens this tab.'],
  },
  {
    id: 'analytics', group: GROUPS[1], title: 'Wealth › Analytics', icon: <PieChart size={16} />, path: '/wealth?tab=analytics',
    summary: 'The advanced tools. Open Wealth, then the Analytics tab.',
    notes: [
      { title: 'Analysis tabs', text: 'Allocation, Risk, Tax, Projection, Calendar and IPO.' },
      { title: 'Projection', text: 'Runs 2,000 simulated futures for your net worth. The shaded band covers the middle 80% of outcomes. Leave the assumptions blank to use the return and volatility suggested by your own mix.' },
      { title: 'Tax-loss harvesting', text: 'Lists unrealised losses you could book to offset gains. Losses are set off within the same bucket: a short-term loss against either, a long-term loss only against long-term.' },
      { title: 'Turning long-term soon', text: 'Lots that will soon cross the long-term line. Waiting for them can lower the tax on selling.' },
    ],
    advanced: [
      'Allocation lets you set a target allocation, then gives a rebalancing plan and a Concentration check.',
      '"Rebalance with new money" tells you where to add fresh money so you do not have to sell winners and trigger tax.',
      'Risk shows plain-English risk flags and your biggest positions as a share of the portfolio.',
      'Gain harvesting shows long-term equity gains you can book tax-free, up to what is left of this year\'s exemption.',
      'Realised lots are matched first-in, first-out, as tax rules require.',
      'Calendar collects deposit and bond maturities and your SIPs. IPO tracks IPO and Pre-IPO positions by stage.',
    ],
  },
  {
    id: 'performance', group: GROUPS[1], title: 'Performance', icon: <LineChart size={16} />, path: '/wealth/performance',
    summary: 'Profit and loss for your investments, including ones you have sold.',
    notes: [
      { title: 'Type filter', text: 'All, Stocks, ETFs, Mutual Funds, Gold, Crypto, FDs & Bonds or Other.' },
      { title: 'Status filter', text: 'All, Active, Partially Sold or Sold. You can also show only Profitable or Loss-making holdings.' },
      { title: 'Period', text: 'Today, This Week, This Month, This Year or All Time. Charts have their own ranges from 1M to ALL.' },
      { title: 'Holdings', text: 'What you invested against what it is worth now. Open one for its detail.' },
    ],
    advanced: ['Combine filters, for example Mutual Funds + Active + Loss-making + This Year, to find what is dragging a year down.', 'Press Ctrl+P to jump here.', 'Tapping the Performance tab again while you are already on it refreshes the data.'],
  },

  /* ── Money and planning ── */
  {
    id: 'money', group: GROUPS[2], title: 'Money', icon: <Wallet size={16} />, path: '/transactions',
    summary: 'Day-to-day income and spending.',
    notes: [
      { title: 'Four tabs', text: 'Transactions (all income and expenses), Budget (plan the month, then watch how it goes), Accounts (bank, card, cash and wallet) and Insights (see where your money goes).' },
      { title: 'Transaction list', text: 'Green is income, red is spending. Each line shows which account it belongs to. Filter by Month, 3M, 6M, FY, All or a Custom range, and by category.' },
      { title: 'Add', text: 'Log an expense, income or transfer. You can also use the green + in the top bar. Transactions can be exported to CSV.' },
    ],
    advanced: ['Set up accounts first so each transaction can be assigned to one.', 'Budget alerts can notify you in the app. Turn them on in Settings under Notifications.', 'Your monthly income and expenses feed the Income & expenses section on Overview and the Essentials health score.'],
  },
  {
    id: 'essentials', group: GROUPS[2], title: 'Essentials', icon: <Target size={16} />, path: '/essentials',
    summary: 'A financial health check, and your savings goals.',
    notes: [
      { title: 'Two tabs', text: 'Financial health and Goals.' },
      { title: 'Your details', text: 'Enter age, monthly income and monthly expenses. They are saved to your account.' },
      { title: 'Health score', text: 'A single score built from your income, expenses, assets and liabilities.' },
      { title: 'Checks', text: 'Individual checks, such as emergency fund and debt ratio, each with its own status.' },
    ],
    advanced: ['Wait until your assets and liabilities have finished loading before trusting a "Critical" status. The page waits for the server to confirm them to avoid a false alarm.', 'On the Goals tab, add a goal with a name, target and currency. Each goal shows a progress bar and a status such as On track, Needs a push or Goal achieved. A goal can follow your net worth automatically.', 'The Goals shortcut on the phone Overview opens this tab.'],
  },
  {
    id: 'import', group: GROUPS[2], title: 'Import', icon: <FileUp size={16} />, path: '/import',
    summary: 'Add many assets at once from your broker\'s export or from a spreadsheet.',
    notes: [
      { title: 'Pick your source', text: 'Choose your broker, such as Zerodha, Groww, INDmoney, Upstox, ICICI Direct, Angel One, Kuvera or MFCentral CAS. Aurafin shows the exact steps to download the right file from that app. Or choose a generic file.' },
      { title: 'Upload', text: 'Drop the file or click to browse. A .csv, .xlsx or .xls works. For a generic file, columns such as Name, Value, Asset Class and Currency are recognised by their header names.' },
      { title: 'Review every row', text: 'Correct a row\'s asset class, or skip it. Nothing is saved yet.' },
      { title: 'Save', text: 'Adds the rows you kept as assets.' },
    ],
    advanced: ['If many rows fail to match, rename your column headers to Name, Value, Asset Class and Currency and upload again.', 'Free accounts can hold up to 30 assets, so import in batches if you are near it.'],
  },

  /* ── Market tools ── */
  {
    id: 'watchlist', group: GROUPS[3], title: 'Watchlist', icon: <Bookmark size={16} />, path: '/watchlist',
    summary: 'Follow stocks you do not own yet.',
    notes: [
      { title: 'Lists', text: 'ALL WATCHLISTS shows every saved stock. Create, rename or delete your own lists to group them.' },
      { title: 'Table', text: 'Each stock shows price, trend, 52-week range, and a bell badge if you set a price alert (≥ means rises to, ≤ means falls to). Sort by Top gainers, Top losers, Biggest movers, price, name or nearness to the 52-week high or low.' },
      { title: 'Notes', text: 'Attach a note to a stock to remember why you saved it.' },
    ],
    advanced: ['Use the search box at the top to add any stock.', 'There is a cap on how many stocks you can save.', 'Your lists, order and notes sync to your account, so they appear on every device.'],
  },
  {
    id: 'auratoday', group: GROUPS[3], title: 'Aura Today (news)', icon: <Newspaper size={16} />, path: '/aura-today',
    summary: 'This week\u2019s important market headlines and news about the stocks you hold, with links to the original source. Save the ones you want to keep.',
    notes: [
      { title: 'Tabs', text: 'All, My holdings (news about stocks you own), Market (general news) and Saved (your bookmarked stories).' },
      { title: 'Save a story', text: 'Tap the bookmark at the top right of any headline. It turns filled. Tap it again to remove it from Saved.' },
      { title: 'Weekly clear', text: 'The list shows Monday to Sunday. On Sunday from 6 pm it is cleared, and fresh news starts early Monday. Saved stories are NOT cleared.' },
    ],
    advanced: [
      'A saved story stays until you un-save it yourself, even after the weekly clear. It is kept on the device you saved it on.',
      'Keyboard: Alt+A opens Aura Today and Alt+B opens your Saved tab. They are listed in Settings under Shortcuts.',
      'Important only keeps the headlines marked with a star. Tap a stock chip to see news for one holding.',
      'Only headlines are shown, with a link to the publisher or exchange page. Check the source before you act. This is information, not advice.',
      'The top five stories of the week also appear on Overview under Top news, with the same bookmark.',
    ],
  },
  {
    id: 'valuation', group: GROUPS[3], title: 'Valuation (X/2 · X/3)', icon: <ValuationIcon size={16} />, path: '/valuation',
    summary: 'A quick check of whether a stock looks cheap or expensive.',
    notes: [
      { title: 'Search and Get valuation', text: 'Pick a stock from the search. Picking only fills the box. The valuation loads when you press Get valuation.' },
      { title: 'Levels bar', text: 'Shows the price against three levels: X, X/2 and X/3, based on the stock\'s lowest P/E and EPS growth. The white line is today\'s price.' },
      { title: 'Things to check', text: 'Appears when the result may mislead, for example cyclical companies or unreliable earnings.' },
    ],
    advanced: ['Your valuation history and valuation watchlist are saved to your account.', 'The same X/2 · X/3 view is available from a stock\'s own page.', 'Treat it as one input. It is not a buy or sell signal.'],
  },
  {
    id: 'volume', group: GROUPS[3], title: 'High volume', icon: <Activity size={16} />, path: '/volume',
    summary: 'Stocks trading on unusually heavy volume.',
    notes: [
      { title: 'Filter', text: 'All, Gainers, Losers, 2× spikes or Saved. You can also limit by price band, such as Under ₹50 or Above ₹1,000.' },
      { title: 'Sort', text: 'By Volume, Value, % change, Spike or Price. Tap a sort again to flip High to Low.' },
      { title: 'Results', text: 'Each row shows how many times the usual volume is trading, and the price change.' },
    ],
    advanced: ['Search finds any NSE stock, not just the ones on screen.', 'A big spike with a big price move often means news or a large buyer.', 'A spike with a small move can mean heavy buying and selling cancelling out.'],
  },
  {
    id: 'swing', group: GROUPS[3], title: 'Swing scan', icon: <TrendingUp size={16} />, path: '/swing',
    summary: 'Stocks ranked by swing-trading setups on the daily chart.',
    notes: [
      { title: 'Universe', text: 'Choose Nifty 50, Nifty 200 or Nifty 500.' },
      { title: 'Setup', text: 'All stocks, Setups, Breakout, Pullback, Bounce or No setup. A bounce means oversold (low RSI) and starting to turn up.' },
      { title: 'Score and sort', text: 'Each stock gets a score. Sort by score, % change, RSI, volume ×, 52-week high or price, and filter to Score 50+ or 70+.' },
      { title: 'Plan', text: 'Entry, stop and target for the setup, with RSI (14) and volume.' },
    ],
    advanced: ['Extra filters include above the 200-day average, near the 52-week high, volume spike and Saved only.', 'Set your own stop, even if the scan suggests one.', 'Setups are ideas to study, not advice.'],
  },
  {
    id: 'calculators', group: GROUPS[3], title: 'Calculators', icon: <Calculator size={16} />, path: '/calculators',
    summary: 'Nine calculators for planning.',
    notes: [
      { title: 'Pick one', text: 'XIRR, SIP, Lumpsum, Phased investment, CAGR, EMI, SWP with inflation, Retirement and FD.' },
      { title: 'Inputs', text: 'Change amounts, rates and years. The result updates with them.' },
      { title: 'Chart', text: 'Shows the growth so you can see the result, not just read it.' },
    ],
    advanced: ['Phased investment lets you add several phases, each with an amount and a from-to range in years.', 'FD can compound annually, half-yearly, quarterly or monthly.'],
  },
  {
    id: 'indices', group: GROUPS[3], title: 'All indices', icon: <Globe size={16} />, path: '/indices',
    summary: 'Live market levels for India and the world.',
    notes: [
      { title: 'Two tabs', text: 'Indian Indices and Global Indices.' },
      { title: 'Index list', text: 'Each index with its level and change today. The strip at the top of every page shows the main ones.' },
      { title: 'Open the page', text: 'On a laptop, click the globe button beside the indices in the top bar.' },
    ],
    advanced: ['Indices are public market data, so this page also works on a shared view-only link.'],
  },

  /* ── Settings, sharing and security ── */
  {
    id: 'settings', group: GROUPS[4], title: 'Settings', icon: <SettingsIcon size={16} />, path: '/settings',
    summary: 'Your account, security and how the app behaves.',
    notes: [
      { title: 'Account and security', text: 'Basic details, Reports, Change password, Change Aurafin pincode and Preferences.' },
      { title: 'Sharing and data', text: 'Notifications, Profiles, Shared access, Data and Shortcuts.' },
      { title: 'Reports', text: 'Choose sections and export a PDF: Portfolio summary, Monthly cashflow, Asset breakdown, Liabilities, Current holdings and Sold investments. The Report shortcut on the phone Overview opens this.' },
      { title: 'New version', text: 'At the end of the menu, below Data. Aurafin updates only from here (or from the What\'s new page), so nothing changes while you are in the middle of something.' },
    ],
    advanced: [
      'Preferences holds Display size (font and screen size), the base currency, the floating eye button, and the gold rate adjustment.',
      'Data lets you download a backup, restore from a backup, or delete all data. Deleting is permanent, so download a backup first.',
      'Shortcuts lists every keyboard shortcut. Press Ctrl+Q to jump to Settings.',
      'Install App adds Aurafin to your home screen.',
    ],
  },
  {
    id: 'notifications', group: GROUPS[4], title: 'Notifications and alerts', icon: <Bell size={16} />,
    summary: 'Price alerts, market summaries and budget alerts, in the bell and as phone pop-ups.',
    notes: [
      { title: 'Bell', text: 'A dot means something new. Open it to read your alerts. Use the ⋯ menu inside to send a test alert or Clear all (with undo).' },
      { title: 'Alerts', text: 'Watchlist price alerts, daily market summaries, index and holding moves, and budget alerts all land here.' },
      { title: 'Pop-ups', text: 'Turn on pop-up notifications to be told even when Aurafin is closed. If your browser blocks them, allow them in the browser\'s site settings.' },
      { title: 'Advanced notifications', text: 'In Settings under Notifications, choose Pre-market (9:00 AM), Market open (9:15 AM) and Market close (3:30 PM) summaries, index moves, holding move thresholds, and quiet hours (IST).' },
    ],
    advanced: ['A weekly digest can be sent to you by email. Turn it on in Settings under Notifications.', 'Quiet hours silence phone pop-ups but you can still read alerts in the bell.', 'Alt+N opens and closes the notification panel.'],
  },
  {
    id: 'sharing', group: GROUPS[4], title: 'Shared access (view-only link)', icon: <Share2 size={16} />,
    summary: 'Give a spouse, advisor or CA a link to look at your portfolio. They see the real app, but cannot change anything, and they do not need an account.',
    notes: [
      { title: 'Create the link', text: 'In Settings under Shared access, tap Create view-only link. You need to be logged in with an account, not guest mode.' },
      { title: 'Copy link', text: 'Send it by message or email. Anyone who has the link can view.' },
      { title: 'Manage it', text: 'Preview shows exactly what they will see. Create a new link replaces the old one right away. Stop sharing makes the link stop working for everyone.' },
      { title: 'What they see', text: 'Overview, Wealth with its tabs, Performance, Money, Essentials, Aura Today, Valuation, High volume, Swing scan, Calculators and All indices, with a View only bar and a Refresh button. Settings, Import, Watchlist and anything that edits show a short "not available in view mode" message.' },
    ],
    advanced: [
      'Private details such as notes, card last-4 digits, folio and UAN numbers, PPF account numbers, property registration details and transaction notes are removed before sharing. Your PIN, security answers and watchlist are never shared. Your age, monthly income and expenses are shared so Essentials can show your financial health.',
      'The shared page refreshes by itself while you use Aurafin, and the viewer can tap Refresh.',
      'Opening your own link never changes your saved data or session.',
    ],
  },
  {
    id: 'lock', group: GROUPS[4], title: 'App lock (PIN)', icon: <Lock size={16} />,
    summary: 'Protect Aurafin with a 4-digit PIN so nobody else can open it on your device.',
    notes: [
      { title: 'PIN dots', text: 'Type your 4 digits. A wrong PIN shakes the dots, and there is no limit on tries.' },
      { title: 'Keypad', text: 'Use the on-screen keypad or your keyboard. Enter confirms.' },
      { title: 'Forgot PIN?', text: 'Sends a code to your email so you can set a new PIN. Guests have no email, so they do not get this option.' },
      { title: 'Turn it on', text: 'In Settings, set up App Lock with a 4-digit PIN. There you can also Lock now, Change PIN or Disable Lock.' },
    ],
    advanced: [
      'The PIN is asked again only after you close the tab or clear the app from recent apps, tap Lock now, or log out and log in again.',
      'When a PIN is set, a small lock button appears in the phone top bar so you can lock at any moment.',
      'The PIN still works with a weak connection, because a protected copy is kept on your device.',
    ],
  },
];

const QUICK_START = [
  { t: 'Add your assets', d: 'Tap the green + and choose Asset, or use Import to bring in a broker export.' },
  { t: 'Add your loans', d: 'Choose Liability in the same menu so net worth is honest.' },
  { t: 'Log your money', d: 'Add accounts and a few transactions in Money so Overview and Essentials can use them.' },
  { t: 'Follow the news', d: 'Open Aura Today for this week\u2019s headlines. Tap the bookmark on a story to keep it after the Sunday clear.' },
  { t: 'Check your score', d: 'Open Wealth › Allocation to see your Portfolio score and what to fix.' },
  { t: 'Protect and share', d: 'Set an App Lock PIN, and create a view-only link if someone needs to see your numbers.' },
];

const NEW_IN_V2 = [
  'Save news with the bookmark on any story, and find it in the Saved tab. Saved news is not cleared on Sunday',
  'Family profiles with an All profiles view and a default profile',
  'Portfolio score with trim and add suggestions',
  'Money at work: today, this week and this month, plus rupees per second',
  'Live 22K and 24K gold price on Overview',
  'Net worth card with 1D, 1W, 1M and 1Y changes, and an include-sold switch',
  'Share your portfolio as a real, view-only copy of the app',
  'High volume scan and Swing scanner',
  'More accurate X/2 · X/3 valuation with Things to check',
  'Swipe up for More, and tab taps that go back first',
  'Charts show values only while you touch them',
  'Advanced notifications with market summaries and quiet hours',
  'Broker-specific import steps, and a full portfolio PDF in Settings',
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
        description={<>Aurafin v{APP_VERSION}: every screen, explained.</>}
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
          <h2 id="pages" className="text-lg font-semibold tracking-tight text-ink">Every screen, explained</h2>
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
                          Tips and details ({g.advanced.length})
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
            <li>The bottom bar has Overview, Wealth, Note and Settings, with the eye in the middle.</li>
            <li>Swipe up along the bottom bar for Valuation, Watchlist, Performance, Money, Essentials, Import, High volume, Swing scan and Calculators.</li>
            <li>Top bar: Search, Bell, the green + to add, and the ⋮ menu for this Tutorial, dark mode and log out.</li>
            <li>On Overview, tap the profile avatars to switch between family members.</li>
            <li>Press or slide along any chart to read its values. They hide again when you lift your finger.</li>
            <li>Pull down on a page to refresh it. Tap a tab while inside a holding to go back to that tab’s first page, and tap it again to refresh.</li>
            <li>Open Install App in Settings to add Aurafin to your home screen.</li>
          </ul>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink"><Lock size={17} className="text-brand-600 dark:text-brand-400" />Privacy and security</h2>
          <ul className="mt-3 space-y-2 text-[13px] text-ink-2 leading-relaxed">
            <li className="flex gap-2"><EyeOff size={15} className="mt-0.5 shrink-0 text-muted" /><span>The eye icon hides every amount. Press Ctrl+M to switch it fast, for example when someone is looking.</span></li>
            <li className="flex gap-2"><Lock size={15} className="mt-0.5 shrink-0 text-muted" /><span>Set App Lock in Settings to protect the app with a 4-digit PIN. Forgot PIN? sends a reset code to your email.</span></li>
            <li className="flex gap-2"><Users size={15} className="mt-0.5 shrink-0 text-muted" /><span>Profiles keep family members separate. Shared access gives someone a view-only copy, and you can stop it any time.</span></li>
            <li className="flex gap-2"><Gem size={15} className="mt-0.5 shrink-0 text-muted" /><span>Your data is saved to your account in the cloud, so logging out does not delete anything. Download a backup from Settings under Data.</span></li>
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
