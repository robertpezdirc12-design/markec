// @markec/bom-nesting — cut optimization (razrez) of demand over stock bars.
// For each profile, distributes required pieces onto standard bars using a
// first-fit-decreasing heuristic, and reports bar count + utilization.

import type { BOM, NestingLine, NestingPlan, Profile } from '@markec/types';

export interface NestOptions {
  /** Standard bar length in mm; defaults to the profile's length_std_mm. */
  stockBarMm?: number;
  /** Saw kerf between pieces on the same bar, in mm. */
  kerfMm?: number;
}

/**
 * Build a nesting plan for one BOM.
 * Returns a plan per profile that has linear demand (totalMm > 0).
 */
export function buildNestingPlan(bom: BOM, catalog: Profile[], opts: NestOptions = {}): NestingPlan[] {
  const kerf = opts.kerfMm ?? 3;
  const stockMap = new Map((opts.stockBarMm ? bom.lines.map((l) => [l.profileId, opts.stockBarMm as number]) : []));
  const profiles = new Map(catalog.map((p) => [p.id, p]));

  const plans: NestingPlan[] = [];
  for (const line of bom.lines) {
    if (line.totalMm <= 0) continue; // skip piece-counted (fasteners)
    const profile = profiles.get(line.profileId);
    if (!profile) continue;
    const stockBarMm = stockMap.get(line.profileId) ?? profile.length_std_mm;
    const plan = nestLine(line.qty, line.totalMm, stockBarMm, kerf, profile, line.wastePct);
    plans.push(plan);
  }
  return plans;
}

/**
 * First-fit-decreasing over a uniform piece set.
 * - `pieces`: number of required pieces.
 * - `totalMm`: total required length (used for utilization).
 * - All pieces share the same target length `totalMm / pieces` (a simplification;
 *   a real cut optimizer takes per-piece target lengths — that's a later phase).
 */
function nestLine(
  pieces: number,
  totalMm: number,
  stockBarMm: number,
  kerfMm: number,
  profile: Profile,
  wastePct: number,
): NestingPlan {
  const pieceLen = totalMm / pieces;
  // How many whole pieces fit on a bar with kerf between them?
  const usable = stockBarMm;
  const fit = (n: number) => n * pieceLen + Math.max(0, n - 1) * kerfMm;
  let perBar = 0;
  while (perBar < pieces && fit(perBar + 1) <= usable) perBar += 1;
  perBar = Math.max(1, perBar);

  const barsNeeded = Math.ceil(pieces / perBar);
  const lines: NestingLine[] = [];
  let remaining = pieces;
  for (let b = 0; b < barsNeeded; b++) {
    const nOnBar = b < barsNeeded - 1 ? perBar : remaining;
    const cuts: NestingLine['cuts'] = [];
    let cursor = 0;
    for (let i = 0; i < nOnBar; i++) {
      const start = cursor;
      const end = Math.round(start + pieceLen);
      cuts.push({ start, end });
      cursor = end + kerfMm;
    }
    lines.push({ profileId: profile.id, cuts, piecesPerBar: nOnBar });
    remaining -= nOnBar;
  }

  // Utilization: used length / total stock length across the bars.
  const totalStock = barsNeeded * stockBarMm;
  const totalUsed = Math.min(totalMm, totalStock);
  const utilizationPct = totalStock > 0 ? Math.round((totalUsed / totalStock) * 1000) / 10 : 0;

  return {
    profileId: profile.id,
    stockBarMm,
    piecesNeeded: pieces,
    barsNeeded,
    utilizationPct,
    lines,
  };
}
