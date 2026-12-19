// Shramba konstrukcijskih rule_set (D5) — sistemski seti (demo-data) + seti po
// meri v localStorage. Struktura je 1:1 s tipom RuleSet, zato migracija na bazo
// pomeni zamenjo skladišča, ne sheme. Sistemski seti so samo za branje.

import type { ConstructionRule, RuleSet } from '@markec/types';
import { RULE_SETS as SYSTEM_RULE_SETS } from './demo-data';

const KEY = 'markec.rulesets.v1';
const MAX_SETS = 20;

function readAll(): RuleSet[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RuleSet[];
    return Array.isArray(parsed) ? parsed.filter(isValidRuleSet) : [];
  } catch {
    return [];
  }
}

function writeAll(list: RuleSet[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SETS)));
  } catch {
    // tiho (poln storage) — UI pokaže napako ob shranjevanju
  }
}

/** Sistemski seti (demo / prihodnje: po tenantu iz baze) — samo za branje. */
export function systemRuleSets(): RuleSet[] {
  return SYSTEM_RULE_SETS;
}

/** Seti po meri (uporabniški, lokalno shranjeni). */
export function listUserRuleSets(): RuleSet[] {
  return readAll();
}

/** Vsota sistemskih in uporabniških setov (za izbire v estimatorjih). */
export function allRuleSets(): RuleSet[] {
  return [...SYSTEM_RULE_SETS, ...readAll()];
}

/** Shrani (ali posodobi po id) uporabniški set. */
export function saveRuleSet(rs: RuleSet): void {
  const rest = readAll().filter((x) => x.id !== rs.id);
  writeAll([rs, ...rest]);
}

export function deleteRuleSet(id: string): void {
  writeAll(readAll().filter((x) => x.id !== id));
}

/** Ali id zaseda sistemski set? (sistemski seti se ne smejo prikriti) */
export function isSystemRuleSetId(id: string): boolean {
  return SYSTEM_RULE_SETS.some((r) => r.id === id);
}

/** Preproga validacija uvoženega/probranega seta. */
export function isValidRuleSet(obj: unknown): obj is RuleSet {
  if (typeof obj !== 'object' || obj === null) return false;
  const o = obj as Record<string, unknown>;
  return (
    typeof o.id === 'string' && o.id.length > 0 &&
    typeof o.name === 'string' &&
    typeof o.source === 'string' &&
    typeof o.version === 'string' &&
    typeof o.validFrom === 'string' &&
    Array.isArray(o.rules) &&
    (o.approvedBy === undefined || typeof o.approvedBy === 'string')
  );
}

/** Strojno preverljive vrste pravil z opisom (za UI obrazec). */
export const RULE_KIND_OPTIONS: Array<{ kind: ConstructionRule['kind']; label: string; needsLimit: boolean }> = [
  { kind: 'MAX_JOIST_SPACING', label: 'Največji razmik nosilcev (terasa / balkon)', needsLimit: true },
  { kind: 'MAX_BOARD_SPAN', label: 'Največja razpetina deske med nosilci', needsLimit: true },
  { kind: 'MIN_FENCE_HEIGHT', label: 'Najmanjša višina ograje', needsLimit: true },
  { kind: 'MAX_SLAT_SPACING', label: 'Največji razmik navpičnih letva (ograja)', needsLimit: true },
  { kind: 'MAX_RISER_HEIGHT', label: 'Največja višina stopnje (stopnice)', needsLimit: true },
  { kind: 'MAX_BATTEN_SPACING', label: 'Največji razmik rešetke (fasada)', needsLimit: true },
  { kind: 'MIN_RAILING_HEIGHT', label: 'Najmanjša višina balkonske ograje', needsLimit: true },
  { kind: 'MAX_RAFTER_SPACING', label: 'Največji razmik špirovcev (nadstrešek)', needsLimit: true },
  { kind: 'CUSTOM', label: 'Pravilo po meri (ročna presoja)', needsLimit: false },
];
