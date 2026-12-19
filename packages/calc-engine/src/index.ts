// @markec/calc-engine — price calculation from a BOM under tenant-scoped settings.
// All money math is rule-based (not an AI estimate). VAT / currency / default
// margin come from CalcSettings (the "rocno" tenant decision) and are
// snapshotted onto the Quote.

import type {
  BOM,
  CalcSettings,
  MaterialPrice,
  Quote,
} from '@markec/types';

/** Labor effort for a model: area-based hours and an hourly rate. */
export interface LaborModel {
  /** Labour hours per m² of surface. */
  hoursPerM2: number;
  /** Hourly rate in the settings currency. */
  ratePerHour: number;
}

export interface CalculateOptions {
  labor?: LaborModel;
  /** Surface area (m²) the labor rate applies to. Defaults to the BOM total m². */
  laborAreaM2?: number;
  /** kilometres of transport to price. */
  transportKm?: number;
  /** Extra line items, e.g. { 'dodatno': 120 }. */
  extras?: Record<string, number>;
}

/**
 * Resolve the active price for a profile from the (manually-maintained) price
 * catalog. Ties broken by the most recent valid_from.
 */
export function resolvePrice(profileId: string, prices: MaterialPrice[]): MaterialPrice | undefined {
  const active = prices.filter((p) => p.profileId === profileId && p.active !== false);
  if (active.length === 0) return undefined;
  const sorted = [...active].sort((a, b) => {
    const av = a.validFrom ? new Date(a.validFrom).getTime() : 0;
    const bv = b.validFrom ? new Date(b.validFrom).getTime() : 0;
    return av - bv;
  });
  return sorted[sorted.length - 1];
}

/**
 * Cost of one BOM line, with waste folded in.
 * - PER_M    : (totalMm / 1000) * priceValue * (1 + wastePct/100)
 * - PER_M2   : totalM2 * priceValue * (1 + wastePct/100)
 * - PER_PIECE: qty * priceValue * (1 + wastePct/100)
 */
export function lineCost(line: BOM['lines'][number], prices: MaterialPrice[]): number {
  const p = resolvePrice(line.profileId, prices);
  const waste = 1 + (line.wastePct || 0) / 100;
  if (!p) return 0;
  switch (p.priceUnit) {
    case 'PER_M':
      return (line.totalMm / 1000) * p.priceValue * waste;
    case 'PER_M2':
      return line.totalM2 * p.priceValue * waste;
    case 'PER_PIECE':
      return line.qty * p.priceValue * waste;
    default:
      return 0;
  }
}

/**
 * Compute a full quote from a BOM under a tenant's settings.
 */
export function calculate(bom: BOM, settings: CalcSettings, opts: CalculateOptions = {}): Quote {
  const { labor, transportKm = 0, extras = {} } = opts;
  const round2 = (n: number) => Math.round(n * 100) / 100;

  // 1) Material cost (waste already reflected in each line's wastePct).
  const materialCost = bom.lines.reduce((sum, line) => sum + lineCost(line, bom.prices), 0);

  // 2) Labor (area-based). Round hours first so the shown hours and the
  //    charged cost stay internally consistent (hours x rate = cost).
  const laborAreaM2 = opts.laborAreaM2 ?? bom.totals.totalM2;
  const rawHours = labor ? laborAreaM2 * labor.hoursPerM2 : 0;
  const laborHours = round2(rawHours);
  const installCost = labor ? round2(laborHours * labor.ratePerHour) : 0;

  // 3) Transport.
  const transport = (settings.transportPerKm ?? 0) * transportKm;

  // 4) Subtotal + margin.
  const extrasTotal = Object.values(extras).reduce((a, b) => a + b, 0);
  const subtotal = materialCost + installCost + transport + extrasTotal;
  const marginPct = settings.defaultMarginPct;
  const marginAmount = (subtotal * marginPct) / 100;

  // 5) Net, VAT, gross.
  const net = subtotal + marginAmount;
  const vatPct = settings.vatPct;
  const vat = (net * vatPct) / 100;
  const gross = net + vat;

  return {
    currency: settings.currency,
    materialCost: round2(materialCost),
    laborHours: round2(laborHours),
    installCost: round2(installCost),
    transport: round2(transport),
    extras,
    subtotal: round2(subtotal),
    marginPct,
    marginAmount: round2(marginAmount),
    net: round2(net),
    vatPct,
    vat: round2(vat),
    gross: round2(gross),
  };
}
