import type { SectorRow } from './sectors';
import type { TargetRange } from '../store/sectorTargetsStore';
import { LOW_FRACTION, planBuckets, type JointPlan, type Kind, type Status } from './rebalanceMath';

export { LOW_FRACTION };
/* A sector only counts as Low once it falls below LOW_FRACTION of its minimum target.
 * Between that and the minimum it is Medium ("close to target"), so a sector at 6.4%
 * against a 7% minimum is not shown as Low. */

export type TargetStatus = Status;

export interface TargetCheck {
  key: string;
  label: string;
  /** Money in the sector today, and its % of your stocks & ETFs. */
  value: number;
  pct: number;
  range: TargetRange;
  /** Where the sector stands today. */
  status: TargetStatus;
  /** What the joint plan does with this sector. */
  kind: Kind;
  /** Rupees to add (low) or trim (high). Solved together with every other sector, so it
   *  is exact: after ALL the advised moves the sector sits on its limit. */
  amount: number;
  /** Money in the sector and its % of the new total after ALL the advised moves. */
  finalValue: number;
  finalPct: number;
  /** The limit (%) the sector is moved to. */
  limitPct?: number;
  /** Inside its range today, but pushed outside by the other moves. */
  pulledIn: boolean;
}

/** Checks every sector that has a target and solves all the add / trim amounts together. */
export function checkTargets(
  rows: SectorRow[],
  total: number,
  targets: Record<string, TargetRange>
): { bySector: Map<string, TargetCheck>; off: TargetCheck[]; follow: TargetCheck[]; plan: JointPlan } {
  const plan = planBuckets(rows.map((r) => ({ key: r.key, label: r.label, value: r.value, range: targets[r.key] })));
  const bySector = new Map<string, TargetCheck>();
  for (const r of rows) {
    const t = targets[r.key];
    const b = plan.byKey.get(r.key);
    if (!t || !b) continue;
    bySector.set(r.key, {
      key: r.key,
      label: r.label,
      value: r.value,
      pct: total > 0 ? (r.value / total) * 100 : 0,
      range: t,
      status: b.status,
      kind: b.kind,
      amount: b.amount,
      finalValue: b.finalValue,
      finalPct: b.finalPct,
      limitPct: b.limitPct,
      pulledIn: b.pulledIn,
    });
  }
  const all = [...bySector.values()];
  return {
    bySector,
    off: all.filter((c) => c.status !== 'ok'),
    follow: all.filter((c) => c.pulledIn),
    plan,
  };
}
