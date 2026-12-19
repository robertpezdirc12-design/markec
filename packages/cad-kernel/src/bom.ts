// @markec/cad-kernel/bom — aggregate placed elements into a bill of materials.
// Net (pre-waste) demand; waste is applied downstream by the calc engine.

import type {
  BOM,
  BomLine,
  Element,
  MaterialPrice,
  Profile,
  WasteRule,
} from '@markec/types';

export interface BOMOptions {
  wasteRules?: WasteRule[];
  prices?: MaterialPrice[];
  catalog?: Profile[];
  currency?: string;
}

/**
 * Build a BOM from placed elements.
 * - Linear elements: totalMm = Σ cutLengthMm * qty; totalM2 = totalMm * width / 1e6.
 * - Piece-counted (fasteners): qty pieces; totalMm = 0; totalM2 = 0.
 */
export function buildBOM(elements: Element[], opts: BOMOptions = {}): BOM {
  const catalog = opts.catalog ?? [];
  const sectionOf = new Map(catalog.map((p) => [p.id, p.section_mm]));

  // Group by profile.
  const byProfile = new Map<string, { pieces: number; totalMm: number; kinds: Set<Element['kind']> }>();
  for (const el of elements) {
    const entry = byProfile.get(el.profileId) ?? { pieces: 0, totalMm: 0, kinds: new Set() };
    entry.pieces += el.qty;
    if (el.cutLengthMm > 0) entry.totalMm += el.cutLengthMm * el.qty;
    if (el.kind !== 'FASTENER') entry.kinds.add(el.kind);
    byProfile.set(el.profileId, entry);
  }

  const wasteMap = new Map((opts.wasteRules ?? []).map((r) => [r.profileId, r.wastePct]));
  const priceMap = new Map((opts.prices ?? []).map((p) => [p.id, p]));

  const lines: BomLine[] = [];
  let totalPieces = 0;
  let totalMmAll = 0;
  let totalM2All = 0;

  for (const [profileId, agg] of byProfile) {
    const profile = catalog.find((p) => p.id === profileId);
    const [w] = sectionOf.get(profileId) ?? [0, 0];
    const totalM2 = agg.totalMm > 0 ? (agg.totalMm * w) / 1e6 : 0;
    const wastePct = wasteMap.get(profileId) ?? 0;
    const priceRef = priceMap.has(profileId) ? (opts.prices ?? []).find((p) => p.profileId === profileId)?.id : undefined;

    lines.push({
      profileId,
      code: profile?.code ?? profileId,
      name: profile?.name ?? profileId,
      qty: agg.pieces,
      totalMm: Math.round(agg.totalMm * 10) / 10,
      totalM2: Math.round(totalM2 * 1000) / 1000,
      wastePct,
      priceRefId: priceRef,
    });

    totalPieces += agg.pieces;
    totalMmAll += agg.totalMm;
    totalM2All += totalM2;
  }

  // Sort: material groups first (by totalMm desc), fasteners last.
  lines.sort((a, b) => {
    if (a.totalMm === 0 && b.totalMm === 0) return 0;
    if (a.totalMm === 0) return 1;
    if (b.totalMm === 0) return -1;
    return b.totalMm - a.totalMm;
  });

  return {
    lines,
    totals: {
      pieces: totalPieces,
      totalMm: Math.round(totalMmAll * 10) / 10,
      totalM2: Math.round(totalM2All * 1000) / 1000,
    },
    wasteRules: opts.wasteRules ?? [],
    prices: opts.prices ?? [],
    currency: opts.currency ?? 'EUR',
  };
}
