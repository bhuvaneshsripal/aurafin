export type SortDir = 'asc' | 'desc';
export interface SortState<K extends string> {
  key: K;
  dir: SortDir;
}

/**
 * One rule for every sortable column header in the app. Tapping a header cycles:
 *   numbers: High → Low, then Low → High, then back to the page's default order
 *   text:    A → Z, then Z → A, then back to the default order
 * Tapping the column that IS the default just flips between its two directions.
 */
export function nextSort<K extends string>(
  cur: SortState<K>,
  key: K,
  def: SortState<K>,
  textKeys: readonly K[] = []
): SortState<K> {
  const first: SortDir = textKeys.includes(key) ? 'asc' : 'desc';
  const second: SortDir = first === 'asc' ? 'desc' : 'asc';
  if (cur.key !== key) return { key, dir: first };
  if (cur.dir === first) return { key, dir: second };
  return key === def.key ? { key, dir: first } : def;
}

/** Words for a direction, so people never have to guess what an arrow means. */
export function sortDirLabel(dir: SortDir, text = false): string {
  if (text) return dir === 'asc' ? 'A → Z' : 'Z → A';
  return dir === 'desc' ? 'High → Low' : 'Low → High';
}
