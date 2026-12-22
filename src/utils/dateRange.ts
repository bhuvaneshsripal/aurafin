import { toIsoDate } from './date';

export type Range = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export const RANGES: { key: Range; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'custom', label: 'Custom' },
];

export function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toIsoDate(d);
}

/** [from, to] inclusive, as YYYY-MM-DD strings (which sort like dates). */
export function rangeBounds(r: Range, custom: [string, string] = ['', '']): [string, string] {
  if (r === 'custom') return custom;
  if (r === 'today') return [daysAgo(0), daysAgo(0)];
  if (r === 'yesterday') return [daysAgo(1), daysAgo(1)];
  if (r === '7d') return [daysAgo(6), daysAgo(0)];
  return [daysAgo(29), daysAgo(0)];
}

export function dayLabel(iso: string) {
  if (iso === daysAgo(0)) return 'Today';
  if (iso === daysAgo(1)) return 'Yesterday';
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
