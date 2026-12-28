import { triggerDownload } from './exportCsv';

/**
 * The styled Excel sheet used by every download button, matching Wealth → Export:
 * bold title, summary box, green section bar, shaded headings, auto-fit columns
 * and green / red profit and loss.
 */
const INK = 'FF0F172A';
const BORDER = { style: 'thin' as const, color: { argb: 'FF94A3B8' } };
const solid = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
const PNL = /p&l|profit|gain|reali[sz]ed|drift|change/i;

export async function exportSheet(filename: string, rows: Record<string, unknown>[], title?: string): Promise<void> {
  if (rows.length === 0) return;
  const base = filename.replace(/\.(csv|xlsx)$/i, '');
  const name = title ?? base.replace(/^aurafin-/, '').replace(/-\d{4}.*$/, '').replace(/-/g, ' ');
  const headers = Object.keys(rows[0]);
  const cols = Math.max(headers.length, 3);

  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Report');

  const head = ws.addRow([`AURAFIN — ${name.toUpperCase()}`]);
  ws.mergeCells(head.number, 1, head.number, cols);
  head.font = { bold: true, size: 16, color: { argb: INK } };
  head.height = 26;

  // Summary box
  const box: [string, string | number][] = [
    ['Exported on', new Date().toLocaleString('en-IN')],
    ['Rows', rows.length],
  ];
  box.forEach(([label, value], i) => {
    const r = ws.addRow([label, value]);
    ws.mergeCells(r.number, 2, r.number, 3);
    for (let c = 1; c <= 3; c++) {
      const cell = r.getCell(c);
      cell.fill = solid('FFF1F5F9');
      cell.font = { bold: true, color: { argb: INK } };
      cell.alignment = { horizontal: 'left' };
      cell.border = {
        top: i === 0 ? BORDER : undefined,
        bottom: i === box.length - 1 ? BORDER : undefined,
        left: c === 1 ? BORDER : undefined,
        right: c === 3 ? BORDER : undefined,
      };
    }
  });
  ws.addRow([]);

  const bar = ws.addRow([`${name.toUpperCase()} (${rows.length})`]);
  ws.mergeCells(bar.number, 1, bar.number, cols);
  bar.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  bar.fill = solid('FF166534');
  bar.height = 22;
  bar.alignment = { vertical: 'middle' };

  const numeric = headers.map((h) => rows.some((r) => typeof r[h] === 'number'));
  const th = ws.addRow(headers);
  th.eachCell((cell, col) => {
    cell.font = { bold: true, color: { argb: INK } };
    cell.fill = solid('FFE2E8F0');
    cell.border = { top: BORDER, bottom: BORDER };
    cell.alignment = { horizontal: numeric[col - 1] ? 'right' : 'left' };
  });

  const widths = headers.map((h) => h.length + 3);
  for (const row of rows) {
    // Text stays text in an .xlsx cell, so it can never run as a formula.
    const r = ws.addRow(headers.map((h) => (row[h] ?? '') as string | number));
    r.eachCell((cell, col) => {
      const v = cell.value;
      const header = headers[col - 1];
      const isNum = typeof v === 'number';
      if (isNum) cell.numFmt = /qty|quantity|entries|days/i.test(header) ? (Number.isInteger(v) ? '#,##0' : '#,##0.####') : '#,##0.00';
      cell.alignment = { horizontal: isNum ? 'right' : 'left' };
      if (isNum && v !== 0 && PNL.test(header)) cell.font = { bold: true, color: { argb: v > 0 ? 'FF15803D' : 'FFB91C1C' } };
      else if (col <= 2) cell.font = { bold: true };
      const length = isNum ? v.toLocaleString('en-IN', { minimumFractionDigits: 2 }).length : String(v ?? '').length;
      widths[col - 1] = Math.max(widths[col - 1], Math.ceil(length * 1.15) + 3);
    });
  }
  // The first column also holds the summary labels.
  widths[0] = Math.max(widths[0], 18);
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = Math.min(w, 60)));

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  triggerDownload(blob, `${base}.xlsx`);
}
