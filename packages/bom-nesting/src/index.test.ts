import { describe, expect, it } from 'vitest';
import { buildNestingPlan } from '../src/index';
import type { BOM, Profile } from '@markec/types';

const P = (id: string, stock: number): Profile => ({
  id, code: id.toUpperCase(), name: id, section_mm: [50, 25], material: 'WPC', length_std_mm: stock, weight_kg_m: 0.5,
});

const CATALOG: Profile[] = [P('p-3000', 3000), P('p-4000', 4000)];

function makeBOM(lines: Array<{ profileId: string; qty: number; totalMm: number; wastePct?: number }>): BOM {
  return {
    lines: lines.map((l, i) => ({
      profileId: l.profileId,
      code: `C${i}`,
      name: l.profileId,
      qty: l.qty,
      totalMm: l.totalMm,
      totalM2: 0,
      wastePct: l.wastePct ?? 0,
    })),
    totals: { pieces: 0, totalMm: 0, totalM2: 0 },
    wasteRules: [],
    prices: [],
    currency: 'EUR',
  };
}

describe('buildNestingPlan — FFD razrez', () => {
  it('packs 10 pieces of 1000 mm onto 3000 mm bars (2 per bar with 3 mm kerf)', () => {
    const bom = makeBOM([{ profileId: 'p-3000', qty: 10, totalMm: 10000 }]);
    const [plan] = buildNestingPlan(bom, CATALOG);
    // fit(2) = 2003 <= 3000, fit(3) = 3006 > 3000 -> 2 per bar -> 5 bars
    expect(plan.barsNeeded).toBe(5);
    expect(plan.lines.length).toBe(5);
    expect(plan.lines[0].piecesPerBar).toBe(2);
    expect(plan.lines[0].cuts).toEqual([
      { start: 0, end: 1000 },
      { start: 1003, end: 2003 },
    ]);
  });

  it('utilization reflects used vs stocked length', () => {
    const bom = makeBOM([{ profileId: 'p-3000', qty: 10, totalMm: 10000 }]);
    const [plan] = buildNestingPlan(bom, CATALOG);
    // 10000 used / 15000 stocked -> 66.7 %
    expect(plan.utilizationPct).toBeCloseTo(66.7, 1);
  });

  it('kerf option widens spacing and can reduce pieces per bar', () => {
    const bom = makeBOM([{ profileId: 'p-3000', qty: 10, totalMm: 10000 }]);
    const [plan] = buildNestingPlan(bom, CATALOG, { kerfMm: 500 });
    // fit(2) = 2500 <= 3000, fit(3) = 4000 > 3000 -> 2 per bar (kerf big)
    expect(plan.lines[0].cuts[1].start).toBe(1500);
  });

  it('kerf 0 packs 3 pieces per 3000 bar', () => {
    const bom = makeBOM([{ profileId: 'p-3000', qty: 10, totalMm: 10000 }]);
    const [plan] = buildNestingPlan(bom, CATALOG, { kerfMm: 0 });
    // 3 per bar -> ceil(10/3) = 4 bars
    expect(plan.barsNeeded).toBe(4);
    expect(plan.lines[0].piecesPerBar).toBe(3);
  });

  it('flags no-bar-fits case: piece longer than stock yields one piece per bar', () => {
    // pieceLen 6000 on 4000 stock — catalog inconsistency; must still produce
    // a plan (one piece per bar) rather than crash, so the UI can warn.
    const bom = makeBOM([{ profileId: 'p-4000', qty: 3, totalMm: 18000 }]);
    const [plan] = buildNestingPlan(bom, CATALOG);
    expect(plan.barsNeeded).toBe(3);
    expect(plan.lines.every((l) => l.piecesPerBar === 1)).toBe(true);
    expect(Math.max(...plan.lines[0].cuts.map((c) => c.end))).toBeGreaterThan(4000);
  });

  it('skips piece-counted lines (totalMm = 0) and unknown profiles', () => {
    const bom = makeBOM([
      { profileId: 'p-3000', qty: 10, totalMm: 10000 },
      { profileId: 'screws', qty: 200, totalMm: 0 },
      { profileId: 'unknown', qty: 4, totalMm: 4000 },
    ]);
    const plans = buildNestingPlan(bom, CATALOG);
    expect(plans.length).toBe(1);
    expect(plans[0].profileId).toBe('p-3000');
  });

  it('produces one plan per linear profile', () => {
    const bom = makeBOM([
      { profileId: 'p-3000', qty: 10, totalMm: 10000, wastePct: 8 },
      { profileId: 'p-4000', qty: 6, totalMm: 24000, wastePct: 5 },
    ]);
    const plans = buildNestingPlan(bom, CATALOG);
    expect(plans.length).toBe(2);
    expect(plans.map((p) => p.profileId)).toEqual(['p-3000', 'p-4000']);
    // piecesNeeded carries the BOM qty
    expect(plans.map((p) => p.piecesNeeded)).toEqual([10, 6]);
  });
});
