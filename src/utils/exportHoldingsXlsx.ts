import { triggerDownload } from './exportCsv';

/**
 * Styled Excel export for Wealth → Export.
 *
 * Layout (one sheet, "Holdings"):
 *   1. A summary box at the top (bold) — counts and totals.
 *   2. ACTIVE HOLDINGS table — what is still held.
 *   3. SOLD STOCKS table — fully sold-out holdings, kept apart so their
 *      zero quantity / realised figures never mix with live holdings.
 * Every column heading (Name, Symbol, Quantity …) is bold.
 */

export type Cell = string | number | '';

export interface HoldingsExportRow {
  Name: string;
  Symbol: string;
  Quantity: Cell;
  'Avg. Cost': Cell;
  'Asset Class': string;
  'Market Cap': string;
  Invested: Cell;
  'Current Price': Cell;
  'Current Value': Cell;
  'P&L': Cell;
  'P&L %': Cell;
  Currency: string;
}

export interface SoldExportRow {
  Name: string;
  Symbol: string;
  'Qty Sold': Cell;
  'Avg. Buy Price': Cell;
  'Avg. Sell Price': Cell;
  'Asset Class': string;
  Invested: Cell;
  'Sale Value': Cell;
  'Realised P&L': Cell;
  'P&L %': Cell;
  'Last Sold On': string;
  Currency: string;
}

const INK = 'FF0F172A';
const HEAD_FILL = 'FFE2E8F0';
const SECTION_GREEN = 'FF166534';
const SECTION_RED = 'FF9F1239';
const BOX_FILL = 'FFF1F5F9';
const BORDER = { style: 'thin' as const, color: { argb: 'FF94A3B8' } };

const num = (v: Cell): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export async function exportHoldingsXlsx(
  filename: string,
  active: HoldingsExportRow[],
  sold: SoldExportRow[]
): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Holdings', { views: [{ state: 'frozen', ySplit: 0 }] });

  const COLS = 12;
  // Rows that span the whole sheet (title, section bars, empty notes) must not drive column widths.
  const skipWidth = new Set<number>();

  // ---------- Summary box ----------
  const currencies = [...new Set([...active.map((r) => r.Currency), ...sold.map((r) => r.Currency)])].filter(Boolean);

  const title = ws.addRow(['AURAFIN — PORTFOLIO EXPORT']);
  ws.mergeCells(title.number, 1, title.number, COLS);
  skipWidth.add(title.number);
  title.font = { bold: true, size: 16, color: { argb: INK } };
  title.height = 26;

  const boxStart = ws.rowCount + 1;
  const boxRow = (label: string, value: string | number, big = false) => {
    const r = ws.addRow([label, value]);
    r.getCell(1).font = { bold: true, size: big ? 12 : 11, color: { argb: INK } };
    r.getCell(2).font = { bold: true, size: big ? 12 : 11, color: { argb: INK } };
    r.getCell(2).alignment = { horizontal: 'left' };
    return r;
  };
  boxRow('Exported on', new Date().toLocaleString('en-IN'));
  boxRow('Active holdings', active.length, true);
  boxRow('Sold stocks', sold.length, true);
  for (const cur of currencies) {
    const a = active.filter((r) => r.Currency === cur);
    const s = sold.filter((r) => r.Currency === cur);
    const invested = a.reduce((t, r) => t + num(r.Invested), 0);
    const value = a.reduce((t, r) => t + num(r['Current Value']), 0);
    const pnl = a.reduce((t, r) => t + num(r['P&L']), 0);
    const realised = s.reduce((t, r) => t + num(r['Realised P&L']), 0);
    boxRow(`Invested (${cur})`, fmt(invested));
    boxRow(`Current value (${cur})`, fmt(value));
    boxRow(`Unrealised P&L (${cur})`, fmt(pnl));
    boxRow(`Realised P&L from sold (${cur})`, fmt(realised));
  }
  const boxEnd = ws.rowCount;
  for (let r = boxStart; r <= boxEnd; r++) {
    for (let c = 1; c <= 3; c++) {
      const cell = ws.getRow(r).getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BOX_FILL } };
      cell.border = {
        top: r === boxStart ? BORDER : undefined,
        bottom: r === boxEnd ? BORDER : undefined,
        left: c === 1 ? BORDER : undefined,
        right: c === 3 ? BORDER : undefined,
      };
    }
  }
  ws.addRow([]);

  // ---------- Table writer ----------
  const writeTable = <T extends object>(heading: string, color: string, rows: T[], headers: (keyof T & string)[], empty: string) => {
    const h = ws.addRow([`${heading} (${rows.length})`]);
    ws.mergeCells(h.number, 1, h.number, COLS);
    skipWidth.add(h.number);
    h.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    h.height = 22;
    h.alignment = { vertical: 'middle' };

    if (rows.length === 0) {
      const e = ws.addRow([empty]);
      skipWidth.add(e.number);
      e.font = { italic: true, color: { argb: 'FF64748B' } };
      ws.addRow([]);
      return;
    }
    const head = ws.addRow(headers);
    head.font = { bold: true, color: { argb: INK } };
    head.eachCell((cell, col) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_FILL } };
      cell.border = { bottom: BORDER, top: BORDER };
      cell.alignment = { horizontal: col <= 2 || headers[col - 1] === 'Asset Class' || headers[col - 1] === 'Currency' ? 'left' : 'right' };
    });
    for (const row of rows) {
      const r = ws.addRow(headers.map((k) => row[k] as unknown as Cell));
      // Name and Symbol are what the person scans first — keep them bold. Quantity stays regular.
      r.getCell(1).font = { bold: true };
      r.getCell(2).font = { bold: true };
      r.eachCell((cell, col) => {
        // Quantity: whole numbers show as "2" (no trailing dot); fractional units keep their decimals.
        if (typeof cell.value === 'number') cell.numFmt = col === 3 ? (Number.isInteger(cell.value) ? '#,##0' : '#,##0.####') : '#,##0.00';
        cell.alignment = { horizontal: typeof cell.value === 'number' ? 'right' : 'left' };
      });
      for (const key of ['P&L', 'Realised P&L'] as const) {
        const idx = headers.indexOf(key as never);
        if (idx < 0) continue;
        const cell = r.getCell(idx + 1);
        if (typeof cell.value === 'number' && cell.value !== 0) {
          cell.font = { bold: true, color: { argb: cell.value > 0 ? 'FF15803D' : 'FFB91C1C' } };
        }
      }
    }
    ws.addRow([]);
  };

  writeTable<HoldingsExportRow>(
    'ACTIVE HOLDINGS',
    SECTION_GREEN,
    active,
    ['Name', 'Symbol', 'Quantity', 'Avg. Cost', 'Asset Class', 'Market Cap', 'Invested', 'Current Price', 'Current Value', 'P&L', 'P&L %', 'Currency'],
    'No active holdings.'
  );

  writeTable<SoldExportRow>(
    'SOLD STOCKS',
    SECTION_RED,
    sold,
    ['Name', 'Symbol', 'Qty Sold', 'Avg. Buy Price', 'Avg. Sell Price', 'Asset Class', 'Invested', 'Sale Value', 'Realised P&L', 'P&L %', 'Last Sold On', 'Currency'],
    'No sold stocks yet.'
  );

  // ---------- Auto-fit every column to its longest value ----------
  const widths: number[] = Array(COLS).fill(8);
  ws.eachRow((row) => {
    if (skipWidth.has(row.number)) return;
    row.eachCell((cell, col) => {
      const v = cell.value;
      if (v === null || v === undefined || v === '') return;
      const text = typeof v === 'number' ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : String(v);
      // Bold text is wider than regular, so give it a little extra room.
      const bold = cell.font?.bold ? 1.15 : 1.05;
      widths[col - 1] = Math.max(widths[col - 1], Math.ceil(text.length * bold) + 3);
    });
  });
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = Math.min(w, 70);
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
