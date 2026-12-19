// D6: Snapshot vsake kalkulacije — cene, pravila odpada, rule_set in nastavitve
// (DDV/marža/valuta/delo) se zamrznejo ob izračunu, da kasnejša sprememba pravil
// ne spremeni zgodovinskih dokumentov (ARCHITECTURE §5.7, §6.2). BOM že vsebuje
// prices + wasteRules, Quote že vsebuje vatPct/marginPct/currency — snapshot je
// torej trajen zapis teh vrednosti + kopija rule_set + vhodni parametri.

import type { BOM, ConstructionParams, Element, Quote, RuleSet } from '@markec/types';

export type SnapshotKind =
  | 'terasa' | 'ograja' | 'stopnice' | 'fasada' | 'balkon' | 'nadstreshek';

export interface CalcSnapshot {
  id: string;
  createdAt: string; // ISO
  kind: SnapshotKind;
  label: string;
  /** Vhodni parametri ob izračunu (1:1 z MarkecProject.inputs). */
  inputs: Record<string, unknown>;
  /** Delovne nastavitve ob izračunu (ura €, km, €/km, h/m², površina dela). */
  settings: Record<string, number>;
  /** Kopija rule_set ob izračunu (kasnejša sprememba seta ne vpliva). */
  ruleSet: RuleSet | null;
  /** Zamrznjena kosovnica (vsebuje prices + wasteRules + currency). */
  bom: BOM;
  /** Zamrznjen izračun ponudbe (vsebuje vatPct/marginPct/currency). */
  quote: Quote;
  warnings: string[];
  /** Zamrznjen geometrijski model za 3D pogled stranke (stari snapshoti ga nimajo). */
  model?: { params: ConstructionParams; elements: Element[] };
}

const KEY = 'markec.snapshots.v1';
const MAX_SNAPSHOTS = 50;

const KINDS: SnapshotKind[] = ['terasa', 'ograja', 'stopnice', 'fasada', 'balkon', 'nadstreshek'];

function readAll(): CalcSnapshot[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CalcSnapshot[];
    return Array.isArray(parsed) ? parsed.filter(isValidSnapshot) : [];
  } catch {
    return [];
  }
}

function writeAll(list: CalcSnapshot[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SNAPSHOTS)));
  } catch {
    // tiho (poln storage) — UI pokaže napako ob shranjevanju
  }
}

/** Vsi zamrznjeni snapshoti, najnovejši prej. */
export function listSnapshots(): CalcSnapshot[] {
  return readAll().sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/** Shrani nov snapshot (dodajanje, ne posodabljanje — zgodovina je nespremenljiva). */
export function saveSnapshot(s: CalcSnapshot): void {
  writeAll([s, ...readAll()]);
}

export function deleteSnapshot(id: string): void {
  writeAll(readAll().filter((x) => x.id !== id));
}

/** Preproga validacija uvoženega/probranega snapshot. */
export function isValidSnapshot(obj: unknown): obj is CalcSnapshot {
  if (typeof obj !== 'object' || obj === null) return false;
  const o = obj as Record<string, unknown>;
  return (
    typeof o.id === 'string' && o.id.length > 0 &&
    typeof o.createdAt === 'string' &&
    typeof o.label === 'string' &&
    KINDS.indexOf(o.kind as SnapshotKind) !== -1 &&
    typeof o.inputs === 'object' && o.inputs !== null &&
    typeof o.settings === 'object' && o.settings !== null &&
    (o.ruleSet === null || (typeof o.ruleSet === 'object' && o.ruleSet !== null)) &&
    typeof o.bom === 'object' && o.bom !== null &&
    Array.isArray((o.bom as BOM).lines) &&
    typeof o.quote === 'object' && o.quote !== null &&
    typeof (o.quote as Quote).gross === 'number' &&
    Array.isArray(o.warnings)
  );
}

/** Globok kopiji brez živih referenc (zamrznitev ob izračunu). */
export function frozenCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
