/**
 * Open / recent / upcoming mainboard IPOs for the Ticker search on the IPO asset type.
 *
 * Why this exists: NSE/Yahoo only know a company once it has a trading symbol, and an IPO
 * company is often filed under its legal name ("Oravel Stays"), not the brand people type
 * ("OYO"). So a normal ticker search finds nothing until listing day. This list is matched
 * by name AND nicknames and pre-fills the IPO tracker (band, lot, dates).
 *
 * It is a hand-kept list: add a row when a new IPO is announced, and delete old rows after
 * listing (once listed, the normal ticker search finds the stock). Dates are ISO yyyy-mm-dd.
 * Leave a field out when it isn't confirmed. Last updated: 16 Dec 2026 (mainboard + SME). Only fields confirmed by public IPO calendars are filled; the rest are left blank.
 */
export interface IpoCatalogEntry {
  /** Name shown in the Name box. */
  name: string;
  /** Nicknames / brands / other spellings people type. */
  aliases: string[];
  /** Placeholder ticker until the exchange issues one; edit it after listing. */
  symbol: string;
  board: 'mainboard' | 'sme';
  priceBandLow?: number;
  priceBandHigh?: number;
  lotSize?: number;
  openDate?: string;
  closeDate?: string;
  allotmentDate?: string;
  listingDate?: string;
  /** Money for non-allotted bids is unblocked / refunded from this date. */
  refundDate?: string;
  /** Allotted shares reach the demat account on this date. */
  dematDate?: string;
  /** Date until which the UPI bid mandate stays valid. */
  mandateEnd?: string;
  /** Total issue size in crore rupees. */
  issueSizeCr?: number;
  /** Discount for the investor type (e.g. employees), when the offer document gives one. "N/A" when there is none. */
  discount?: string;
  /** Last grey-market premium per share I could verify, with its date and source. Changes daily. */
  gmp?: number;
  gmpAsOf?: string;
  gmpSource?: string;
}

export const IPO_CATALOG: IpoCatalogEntry[] = [
  // --- Open / awaiting allotment or listing ---
  {
    name: 'Oravel Stays (OYO / PRISM)', aliases: ['OYO', 'PRISM', 'ORAVEL', 'ORAVEL STAYS', 'OYO ROOMS', 'OYO PRISM'],
    symbol: 'ORAVEL', board: 'mainboard', priceBandLow: 12, priceBandHigh: 13, lotSize: 1153,
    openDate: '2026-12-11', closeDate: '2026-12-15', allotmentDate: '2026-12-16', listingDate: '2026-12-18',
    issueSizeCr: 3350,
    gmp: 0.2, gmpAsOf: '2026-12-11', gmpSource: 'ipoguru.in',
  },
  {
    name: 'Atomberg Technologies', aliases: ['ATOMBERG', 'ATOMBERG FANS'],
    symbol: 'ATOMBERG', board: 'mainboard', priceBandLow: 120, priceBandHigh: 127, lotSize: 118,
    openDate: '2026-12-11', closeDate: '2026-12-15', allotmentDate: '2026-12-16', listingDate: '2026-12-18',
    issueSizeCr: 1329.57,
  },
  {
    name: 'Govindah Nutrition', aliases: ['GOVINDAH', 'GOVINDAH NUTRITION'],
    symbol: 'GOVINDAH', board: 'sme', priceBandLow: 169, priceBandHigh: 178, lotSize: 800,
    openDate: '2026-12-11', closeDate: '2026-12-15', listingDate: '2026-12-18',
    issueSizeCr: 72.08,
  },
  // --- Opening this week and next ---
  {
    name: 'Dasra Healthcare', aliases: ['DASRA', 'DASRA HEALTHCARE'],
    symbol: 'DASRA', board: 'sme', priceBandLow: 184, priceBandHigh: 194, lotSize: 600,
    openDate: '2026-12-15', closeDate: '2026-12-17', allotmentDate: '2026-12-18',
    refundDate: '2026-12-21', dematDate: '2026-12-21', listingDate: '2026-12-22',
    issueSizeCr: 72.75, discount: 'N/A',
  },
  {
    name: 'Alps Digital Devices', aliases: ['ALPS', 'ALPSDIGITAL', 'ALPS DIGITAL', 'ALPS DIGITAL DEVICES'],
    symbol: 'ADD', board: 'sme', priceBandLow: 112, priceBandHigh: 118, lotSize: 1200,
    openDate: '2026-12-15', closeDate: '2026-12-17', listingDate: '2026-12-22',
    issueSizeCr: 56.75,
  },
  {
    name: 'Paptech Corp', aliases: ['PAPTECH', 'PAPTECH CORP', 'PAP TECH'],
    symbol: 'PAPTECH', board: 'sme', priceBandLow: 95, priceBandHigh: 100, lotSize: 1200,
    openDate: '2026-12-15', closeDate: '2026-12-17', allotmentDate: '2026-12-18', listingDate: '2026-12-22',
    issueSizeCr: 39.96,
  },
  {
    name: 'Meta Tech Ventures', aliases: ['META TECH', 'META TECH VENTURES'],
    symbol: 'METATECH', board: 'sme', priceBandHigh: 77, lotSize: 1600,
    openDate: '2026-12-15', closeDate: '2026-12-17', listingDate: '2026-12-22',
    issueSizeCr: 16.18,
  },
  {
    name: 'Svatantra Microfin', aliases: ['SVATANTRA', 'SVATANTRA MICROFIN'],
    symbol: 'SVATANTRA', board: 'mainboard', priceBandLow: 104, priceBandHigh: 110, lotSize: 136,
    openDate: '2026-12-16', closeDate: '2026-12-18', allotmentDate: '2026-12-21',
    refundDate: '2026-12-22', dematDate: '2026-12-22', listingDate: '2026-12-23', mandateEnd: '2027-01-02',
    issueSizeCr: 2238, discount: 'N/A',
  },
  {
    name: 'Silverton Industries', aliases: ['SILVERTON', 'SILVERTON INDUSTRIES'],
    symbol: 'SILVERTON', board: 'mainboard', priceBandLow: 68, priceBandHigh: 72, lotSize: 208,
    openDate: '2026-12-16', closeDate: '2026-12-18', listingDate: '2026-12-23',
    issueSizeCr: 425,
  },
  {
    name: 'APPL Containers', aliases: ['APPL', 'APPLCONT', 'APPL CONTAINERS'],
    symbol: 'APPLCONTNR', board: 'mainboard', priceBandLow: 774, priceBandHigh: 819, lotSize: 18,
    openDate: '2026-12-17', closeDate: '2026-12-21', listingDate: '2026-12-24',
    issueSizeCr: 306.72,
  },
  {
    name: 'Carlsberg India', aliases: ['CARLSBERG', 'CARLSBERG INDIA'],
    symbol: 'CARLINDIA', board: 'mainboard', priceBandLow: 404, priceBandHigh: 425, lotSize: 35,
    openDate: '2026-12-17', closeDate: '2026-12-21', listingDate: '2026-12-24',
  },
  {
    name: 'Hotel Polo Towers', aliases: ['POLO TOWERS', 'POLOTOWERS', 'HOTEL POLO', 'HOTEL POLO TOWERS'],
    symbol: 'HOTELPOLO', board: 'mainboard', priceBandLow: 255, priceBandHigh: 268, lotSize: 55,
    openDate: '2026-12-17', closeDate: '2026-12-21', listingDate: '2026-12-24',
  },
  {
    name: 'Ujin Pharma', aliases: ['UJIN', 'UJIN PHARMA'],
    symbol: 'UJINPHARMA', board: 'mainboard', priceBandLow: 145, priceBandHigh: 153, lotSize: 90,
    openDate: '2026-12-17', closeDate: '2026-12-21', listingDate: '2026-12-24',
  },
  {
    name: 'Anjali Labtech', aliases: ['ANJALI', 'ANJALI LABTECH'],
    symbol: 'ANJALILAB', board: 'mainboard', priceBandLow: 512, priceBandHigh: 539, lotSize: 27,
    openDate: '2026-12-18', closeDate: '2026-12-22', listingDate: '2026-12-28',
    issueSizeCr: 1225,
  },
  {
    name: 'NDR InvIT Trust', aliases: ['NDR', 'NDR INVIT', 'NDR INVIT TRUST'],
    symbol: 'NDRINVIT', board: 'mainboard', priceBandHigh: 145,
    openDate: '2026-12-18', closeDate: '2026-12-22',
  },
  {
    name: 'Transline Technologies', aliases: ['TRANSLINE', 'TRANSLINE TECHNOLOGIES'],
    symbol: 'TRANSLINE', board: 'mainboard', priceBandHigh: 280,
    openDate: '2026-12-21', closeDate: '2026-12-23',
  },
  {
    name: 'Hindustan Coca-Cola Beverages', aliases: ['HINDUSTAN COCA COLA', 'COCA COLA', 'COCA-COLA', 'HCCB'],
    symbol: 'HCCB', board: 'mainboard',
  },
  // --- Recently closed (shown as CLOSED in the IPO list for about three weeks) ---
  { name: 'Foodlink F&B Holdings (India)', aliases: ['FOODLINK', 'FOODLINK F&B'], symbol: 'FOODLINK', board: 'mainboard', priceBandLow: 181, priceBandHigh: 191, issueSizeCr: 360.76, openDate: '2026-11-26', closeDate: '2026-11-30' },
  { name: 'Matangi Rubber', aliases: ['MATANGI', 'MATANGI RUBBER'], symbol: 'MATANGI', board: 'mainboard', priceBandLow: 163, priceBandHigh: 172, lotSize: 87, issueSizeCr: 125.16, openDate: '2026-12-01', closeDate: '2026-12-03' },
  { name: 'Monomark Engineering (India)', aliases: ['MONOMARK', 'MONOMARK ENGINEERING'], symbol: 'MONOMARK', board: 'mainboard', priceBandLow: 60, priceBandHigh: 65, lotSize: 225, issueSizeCr: 175.5, openDate: '2026-12-02', closeDate: '2026-12-04' },
  { name: 'Swara Baby Products', aliases: ['SWARA', 'SWARA BABY'], symbol: 'SWARA', board: 'mainboard', priceBandLow: 105, priceBandHigh: 111, lotSize: 135, issueSizeCr: 799.88, openDate: '2026-12-02', closeDate: '2026-12-04' },
  { name: 'Encube Ethicals', aliases: ['ENCUBE', 'ENCUBE ETHICALS'], symbol: 'ENCUBE', board: 'mainboard', priceBandLow: 625, priceBandHigh: 657, lotSize: 22, issueSizeCr: 2830.79, openDate: '2026-12-03', closeDate: '2026-12-07' },
  { name: 'TMC Transformers (India)', aliases: ['TMC', 'TMC TRANSFORMERS', 'TMCINDIA'], symbol: 'TMCINDIA', board: 'mainboard', priceBandLow: 611, priceBandHigh: 642, lotSize: 23, issueSizeCr: 549.79, openDate: '2026-12-04', closeDate: '2026-12-08' },
  { name: 'Travelstack Tech', aliases: ['TRAVELSTACK', 'TRAVELPLUS', 'TRAVELSTACK TECH'], symbol: 'TRAVELPLUS', board: 'mainboard', priceBandLow: 166, priceBandHigh: 175, lotSize: 85, issueSizeCr: 662.65, openDate: '2026-12-04', closeDate: '2026-12-08' },
  { name: 'Integris Medtech', aliases: ['INTEGRIS', 'INTEGRIS MEDTECH'], symbol: 'INTEGRIS', board: 'mainboard', priceBandLow: 450, priceBandHigh: 473, issueSizeCr: 1112.6, openDate: '2026-12-04', closeDate: '2026-12-08' },
];

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function searchIpoCatalog(query: string): IpoCatalogEntry[] {
  const q = norm(query);
  if (q.length < 2) return [];
  return IPO_CATALOG.filter((e) => [e.name, e.symbol, ...e.aliases].some((k) => {
    const n = norm(k);
    return n.includes(q) || q.includes(n);
  }));
}

const fmt = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

/** Short status for the dropdown row, e.g. "IPO · open till 15 Dec" / "IPO · lists 18 Dec". */
export function ipoStatusLabel(e: IpoCatalogEntry, now = new Date()): string {
  const tag = e.board === 'sme' ? 'SME IPO' : 'IPO';
  const day = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`).getTime() : undefined);
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const open = day(e.openDate), close = day(e.closeDate), allot = day(e.allotmentDate), list = day(e.listingDate);
  if (open !== undefined && t === open && close === undefined) return `${tag} · opens today`;
  if (open !== undefined && t < open) return `${tag} · opens ${fmt(e.openDate)}`;
  if (close !== undefined && t <= close) return `${tag} · open till ${fmt(e.closeDate)}`;
  if (list !== undefined && t < list) return `${tag} · lists ${fmt(e.listingDate)}`;
  if (allot !== undefined && t <= allot) return `${tag} · allotment ${fmt(e.allotmentDate)}`;
  return tag;
}

/** Hint under the GMP box, e.g. "Pre-filled: ₹0.2 on 11 Dec (ipoguru.in). GMP changes daily - update it." */
export function gmpHint(e: IpoCatalogEntry): string | undefined {
  if (e.gmp === undefined) return undefined;
  return `Pre-filled: ₹${e.gmp} on ${fmt(e.gmpAsOf)}${e.gmpSource ? ` (${e.gmpSource})` : ''}. GMP changes daily and is unofficial - update it.`;
}

/** True until listing day is over: the IPO is upcoming, open, or awaiting allotment/listing. */
export function isIpoCurrent(e: IpoCatalogEntry, now = new Date()): boolean {
  const last = e.listingDate ?? e.allotmentDate ?? e.closeDate ?? e.openDate;
  if (!last) return true;
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // Without a confirmed listing date, keep it for a week after the last known date.
  const grace = e.listingDate ? 0 : 7 * 86400000;
  return t <= new Date(`${last}T00:00:00`).getTime() + grace;
}

/** Ongoing / upcoming IPOs matching the text (listed ones are dropped, the normal search finds those). */
export function searchCurrentIpos(query: string): IpoCatalogEntry[] {
  return searchIpoCatalog(query).filter((e) => isIpoCurrent(e));
}


// ---------------------------------------------------------------------------------------------
// IPO list (Add Asset > Equity > IPO): Ongoing / Upcoming tabs like a broker's IPO page.
// ---------------------------------------------------------------------------------------------

/**
 * open       - bidding window is on right now ("Apply")
 * pre_apply  - opens today (before 10 am) or tomorrow ("Pre-apply")
 * upcoming   - opens later (Upcoming tab)
 * closed     - bidding ended within the last 3 weeks ("CLOSED")
 */
export type IpoListStatus = 'open' | 'pre_apply' | 'upcoming' | 'closed';

const DAY = 86400000;
const BIDDING_STARTS_HOUR = 10;
/** How long a closed IPO stays in the Ongoing tab. */
const CLOSED_VISIBLE_DAYS = 21;

const dayMs = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Where an IPO sits in the list right now, or undefined when it is too old to show. */
export function ipoListStatus(e: IpoCatalogEntry, now = new Date()): IpoListStatus | undefined {
  const t = startOfDay(now);
  if (!e.openDate) return 'upcoming'; // dates not announced yet
  const open = dayMs(e.openDate);
  const close = e.closeDate ? dayMs(e.closeDate) : open + 2 * DAY;
  if (t > close) return t - close <= CLOSED_VISIBLE_DAYS * DAY ? 'closed' : undefined;
  if (t >= open) return t === open && now.getHours() < BIDDING_STARTS_HOUR ? 'pre_apply' : 'open';
  return open - t <= DAY ? 'pre_apply' : 'upcoming';
}

const ORDER: Record<IpoListStatus, number> = { open: 0, pre_apply: 0, upcoming: 1, closed: 2 };

/** Sort like a broker's list: live and pre-apply by opening date, then closed ones oldest to newest. */
export function compareIpoList(a: IpoCatalogEntry, b: IpoCatalogEntry, now = new Date()): number {
  const sa = ipoListStatus(a, now) ?? 'closed';
  const sb = ipoListStatus(b, now) ?? 'closed';
  if (ORDER[sa] !== ORDER[sb]) return ORDER[sa] - ORDER[sb];
  const key = (e: IpoCatalogEntry, st: IpoListStatus) => (st === 'closed' ? e.closeDate : e.openDate) ?? '9999-12-31';
  return key(a, sa).localeCompare(key(b, sb));
}

const ordinal = (n: number) => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

/** "15th - 17th Dec", "30th Nov - 2nd Dec", or "Dates awaited". */
export function ipoDateRange(e: IpoCatalogEntry): string {
  if (!e.openDate) return 'Dates awaited';
  const o = new Date(`${e.openDate}T00:00:00`);
  const mon = (d: Date) => d.toLocaleDateString('en-IN', { month: 'short' });
  if (!e.closeDate) return `${ordinal(o.getDate())} ${mon(o)}`;
  const c = new Date(`${e.closeDate}T00:00:00`);
  return o.getMonth() === c.getMonth()
    ? `${ordinal(o.getDate())} - ${ordinal(c.getDate())} ${mon(c)}`
    : `${ordinal(o.getDate())} ${mon(o)} - ${ordinal(c.getDate())} ${mon(c)}`;
}

/** "₹184 - ₹194", "₹77" (single price), or "Price band awaited". */
export function ipoPriceBand(e: IpoCatalogEntry): string {
  const { priceBandLow: lo, priceBandHigh: hi } = e;
  if (hi === undefined && lo === undefined) return 'Price band awaited';
  if (lo === undefined || hi === undefined || lo === hi) return `₹${hi ?? lo}`;
  return `₹${lo} - ₹${hi}`;
}

// ---------------------------------------------------------------------------------------------
// IPO details screen: status timeline.
// ---------------------------------------------------------------------------------------------

export interface IpoTimelineStep {
  key: 'start' | 'end' | 'allotment' | 'refund' | 'demat' | 'listing' | 'mandate';
  label: string;
  /** yyyy-mm-dd, or undefined when not announced yet. */
  date?: string;
  /** True when the date is worked out from the standard schedule, not taken from the offer calendar. */
  estimated: boolean;
  /** Short explanation shown behind the (i) button. */
  info?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Adds working days (Mon-Fri; exchange holidays are not known here) to an ISO date. */
export function addWorkingDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00`);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1;
  }
  return toIso(d);
}

/**
 * Offer start -> offer end -> allotment -> refund -> demat -> listing (-> mandate end).
 * Confirmed dates win. Otherwise allotment is 1 working day after close, refund and demat 1 after that,
 * and listing 2 after allotment (the SEBI T+3 timetable), flagged as estimated. Mandate end is only shown when known.
 */
export function ipoTimeline(e: IpoCatalogEntry): IpoTimelineStep[] {
  const allot = e.allotmentDate ?? (e.closeDate ? addWorkingDays(e.closeDate, 1) : undefined);
  const refund = e.refundDate ?? (allot ? addWorkingDays(allot, 1) : undefined);
  const demat = e.dematDate ?? refund;
  const listing = e.listingDate ?? (allot ? addWorkingDays(allot, 2) : undefined);
  const steps: IpoTimelineStep[] = [
    { key: 'start', label: 'Offer start', date: e.openDate, estimated: false },
    { key: 'end', label: 'Offer end', date: e.closeDate, estimated: false },
    { key: 'allotment', label: 'Allotment', date: allot, estimated: !e.allotmentDate && !!allot },
    {
      key: 'refund', label: 'Refund initiation', date: refund, estimated: !e.refundDate && !!refund,
      info: 'The day money blocked for bids that were not allotted shares is released back to your account.',
    },
    { key: 'demat', label: 'Demat transfer', date: demat, estimated: !e.dematDate && !!demat },
    { key: 'listing', label: 'Listing', date: listing, estimated: !e.listingDate && !!listing },
  ];
  if (e.mandateEnd) {
    steps.push({
      key: 'mandate', label: 'Mandate end', date: e.mandateEnd, estimated: false,
      info: 'Your UPI bid mandate stays valid until this date. Allotment money is debited within it.',
    });
  }
  return steps;
}

/** "₹72.75Cr", "₹3,350Cr" (Indian digit grouping, up to 2 decimals) or undefined. */
export function ipoIssueSize(e: IpoCatalogEntry): string | undefined {
  if (e.issueSizeCr === undefined) return undefined;
  const n = e.issueSizeCr.toLocaleString('en-IN', { maximumFractionDigits: e.issueSizeCr >= 1000 ? 0 : 2 });
  return `₹${n}Cr`;
}
