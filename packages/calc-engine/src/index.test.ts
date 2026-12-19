import { describe, expect, it } from 'vitest';
import { generate } from '@markec/cad-kernel';
import { calculate, resolvePrice, lineCost } from './index';
import type { CalcSettings, DeckParams, MaterialPrice, Profile, WasteRule } from '@markec/types';

// Self-contained fixtures (packages stay autonomous per ARCHITECTURE §10).
const CATALOG: Profile[] = [
  { id: 'board-90x14', code: 'B9014', name: 'WPC deska 90×14', section_mm: [90, 14], material: 'WPC', length_std_mm: 4000, weight_kg_m: 0.9 },
  { id: 'joist-45x21', code: 'J4521', name: 'WPC podkonstrukcija 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.5 },
  { id: 'screw-wpc', code: 'VWPC', name: 'Vijak za WPC', section_mm: [4, 30], material: 'WPC', length_std_mm: 30, weight_kg_m: 0.001 },
  { id: 'frame-45x21', code: 'F4521', name: 'Robni profil 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.4 },
];

const DECK: DeckParams = {
  type: 'DECK',
  length: 6000,
  width: 4000,
  boardGap: 2,
  joistSpacing: 400,
  joistSpan: 'WIDTH',
  screwSpacingMm: 500,
  hasFrame: false,
  boardProfileId: 'board-90x14',
  joistProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

// Manual price catalog (rocno decision), per profile.
const PRICES: MaterialPrice[] = [
  { id: 'px-board', profileId: 'board-90x14', provider: 'WPC-Pro', priceValue: 18.5, priceUnit: 'PER_M2', currency: 'EUR', active: true },
  { id: 'px-joist', profileId: 'joist-45x21', provider: 'WPC-Pro', priceValue: 2.1, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-screw', profileId: 'screw-wpc', provider: 'Fixit', priceValue: 0.15, priceUnit: 'PER_PIECE', currency: 'EUR', active: true },
];

const WASTE: WasteRule[] = [
  { profileId: 'board-90x14', wastePct: 8, cutLossMm: 5 },
  { profileId: 'joist-45x21', wastePct: 5, cutLossMm: 3 },
];

const SETTINGS: CalcSettings = { currency: 'EUR', vatPct: 22, defaultMarginPct: 18, transportPerKm: 0.5 };

describe('calc engine (rule-based, not AI)', () => {
  it('resolves the active price for a profile', () => {
    const joist = resolvePrice('joist-45x21', PRICES);
    expect(joist?.priceUnit).toBe('PER_M');
    expect(joist?.priceValue).toBe(2.1);
  });

  it('applies waste to a PER_M line: 64 m * 2.1 EUR * 1.05', () => {
    const line = { profileId: 'joist-45x21', code: 'J4521', name: '', qty: 16, totalMm: 64000, totalM2: 0, wastePct: 5 };
    const expected = (64000 / 1000) * 2.1 * 1.05;
    const got = lineCost(line, PRICES);
    expect(Math.abs(got - expected)).toBeLessThan(0.01);
  });

  it('computes the full chain: material -> margin -> VAT -> gross', () => {
    const { bom } = generate(DECK, { catalog: CATALOG, wasteRules: WASTE, prices: PRICES, currency: 'EUR' });
    const q = calculate(bom, SETTINGS, { labor: { hoursPerM2: 0.35, ratePerHour: 35 }, transportKm: 12 });

    expect(q.materialCost).toBeGreaterThan(0);
    expect(q.laborHours).toBeCloseTo(0.35 * bom.totals.totalM2, 1);
    expect(q.installCost).toBeCloseTo(q.laborHours * 35, 1);
    expect(q.transport).toBeCloseTo(0.5 * 12, 1);
    expect(q.marginAmount).toBeCloseTo((q.subtotal * 18) / 100, 1);
    expect(q.vat).toBeCloseTo((q.net * 22) / 100, 1);
    expect(q.gross).toBeCloseTo(q.net + q.vat, 1);
    expect(q.currency).toBe('EUR');
  });

  it('VAT / currency / margin are tenant-scoped, not constants', () => {
    const { bom } = generate(DECK, { catalog: CATALOG, wasteRules: WASTE, prices: PRICES, currency: 'EUR' });
    const q = calculate(bom, { currency: 'GBP', vatPct: 8, defaultMarginPct: 10 });
    expect(q.currency).toBe('GBP');
    expect(q.vatPct).toBe(8);
    expect(q.marginPct).toBe(10);
  });

  it('returns 0 material cost when no price exists (surfaces as data error)', () => {
    const { bom } = generate(DECK, { catalog: CATALOG, wasteRules: WASTE, prices: [] });
    const q = calculate(bom, SETTINGS);
    expect(q.materialCost).toBe(0);
  });
});
