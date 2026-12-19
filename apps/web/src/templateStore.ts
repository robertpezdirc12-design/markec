// A7: predloge konstrukcij — sistemske (privzete za vsak tip) + uporabniške
// (shrani trenutne parametre). Struktura je 1:1 z MarkecProject.inputs, zato
// predloga uporabi isti onLoad kot projekt; migracija na bazo = zamenjava
// skladišča, ne sheme.

import type { MarkecProject } from './project';

export interface ConstructionTemplate {
  id: string;
  name: string;
  kind: MarkecProject['kind'];
  description: string;
  inputs: Record<string, unknown>;
  ruleSetId: string;
  createdAt?: string; // ISO, samo uporabniške
}

const KEY = 'markec.templates.v1';
const MAX_TEMPLATES = 20;

const BASE = { laborRate: 35, transportKm: 12, vatPct: 22, marginPct: 18 };

/** Sistemske predloge — dve na tip, izhajajo iz demo privzetih parametrov. */
export const SYSTEM_TEMPLATES: ConstructionTemplate[] = [
  {
    id: 'SYS-DECK-1', name: 'Terasa 6000 × 4000 — standard', kind: 'terasa',
    description: 'Deske 90 × 14, razmik 2 mm, nosilci na 400 mm.', ruleSetId: 'SI',
    inputs: { length: 6000, width: 4000, gap: 2, joistSpacing: 400, ...BASE },
  },
  {
    id: 'SYS-DECK-2', name: 'Terasa 8000 × 5000 — velika', kind: 'terasa',
    description: 'Daljši razpon, nosilci na 350 mm.', ruleSetId: 'SI',
    inputs: { length: 8000, width: 5000, gap: 3, joistSpacing: 350, ...BASE },
  },
  {
    id: 'SYS-FENCE-1', name: 'Ograja 6000 × 1000 — standard', kind: 'ograja',
    description: 'Stebri na 1000 mm, dve vodoravni letvi, letve na 80 mm.', ruleSetId: 'SI',
    inputs: { length: 6000, height: 1000, postSpacing: 1000, railCount: 2, slatSpacing: 80, ...BASE },
  },
  {
    id: 'SYS-FENCE-2', name: 'Ograja 10000 × 1400 — visoka', kind: 'ograja',
    description: 'Zasebnostna ograja, stebri na 1100 mm, tri letve.', ruleSetId: 'SI',
    inputs: { length: 10000, height: 1400, postSpacing: 1100, railCount: 3, slatSpacing: 60, ...BASE },
  },
  {
    id: 'SYS-STAIRS-1', name: 'Stopnice 1000 mm vzpon — 6 stopnic', kind: 'stopnice',
    description: 'Globina 300 mm, širina 1200 mm.', ruleSetId: 'SI',
    inputs: { totalRise: 1000, treadDepth: 300, width: 1200, ...BASE },
  },
  {
    id: 'SYS-STAIRS-2', name: 'Stopnice 2000 mm vzpon — 12 stopnic', kind: 'stopnice',
    description: 'Globina 290 mm, širina 1500 mm.', ruleSetId: 'SI',
    inputs: { totalRise: 2000, treadDepth: 290, width: 1500, ...BASE },
  },
  {
    id: 'SYS-FASADA-1', name: 'Fasada 8000 × 3000 — navpično', kind: 'fasada',
    description: 'Navpična obloga, rešetka na 600 mm.', ruleSetId: 'SI',
    inputs: { length: 8000, height: 3000, boardGap: 8, battenSpacing: 600, orientation: 'VERTICAL', ...BASE },
  },
  {
    id: 'SYS-FASADA-2', name: 'Fasada 12000 × 4000 — vodoravno', kind: 'fasada',
    description: 'Vodoravna obloga, rešetka na 500 mm.', ruleSetId: 'SI',
    inputs: { length: 12000, height: 4000, boardGap: 8, battenSpacing: 500, orientation: 'HORIZONTAL', ...BASE },
  },
  {
    id: 'SYS-BALKON-1', name: 'Balkon 4000 × 1500 — standard', kind: 'balkon',
    description: 'Ograja 1100 mm, stebri na 1000 mm, letve na 80 mm.', ruleSetId: 'SI',
    inputs: { length: 4000, width: 1500, boardGap: 3, joistSpacing: 400, railHeight: 1100, postSpacing: 1000, railCount: 2, slatSpacing: 80, ...BASE },
  },
  {
    id: 'SYS-BALKON-2', name: 'Balkon 6000 × 2000 — velik', kind: 'balkon',
    description: 'Globlji balkon, ograja 1100 mm.', ruleSetId: 'SI',
    inputs: { length: 6000, width: 2000, boardGap: 3, joistSpacing: 400, railHeight: 1100, postSpacing: 1200, railCount: 2, slatSpacing: 80, ...BASE },
  },
  {
    id: 'SYS-CANOPY-1', name: 'Nadstrešek 5000 × 3000 — standard', kind: 'nadstreshek',
    description: 'Padec 400 mm (13 %), špirovci na 700 mm.', ruleSetId: 'SI',
    inputs: { length: 5000, depth: 3000, wallHeight: 2800, frontHeight: 2400, rafterSpacing: 700, purlinSpacing: 600, postSpacing: 1500, ...BASE },
  },
  {
    id: 'SYS-CANOPY-2', name: 'Nadstrešek 8000 × 3500 — širok', kind: 'nadstreshek',
    description: 'Padec 500 mm, špirovci na 650 mm.', ruleSetId: 'SI',
    inputs: { length: 8000, depth: 3500, wallHeight: 3000, frontHeight: 2500, rafterSpacing: 650, purlinSpacing: 600, postSpacing: 1600, ...BASE },
  },
];

function readAll(): ConstructionTemplate[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ConstructionTemplate[];
    return Array.isArray(parsed) ? parsed.filter(isValidTemplate) : [];
  } catch {
    return [];
  }
}

function writeAll(list: ConstructionTemplate[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_TEMPLATES)));
  } catch {
    // tiho (poln storage)
  }
}

export function systemTemplates(kind?: MarkecProject['kind']): ConstructionTemplate[] {
  return kind === undefined ? SYSTEM_TEMPLATES : SYSTEM_TEMPLATES.filter((t) => t.kind === kind);
}

export function userTemplates(kind?: MarkecProject['kind']): ConstructionTemplate[] {
  const list = readAll();
  return kind === undefined ? list : list.filter((t) => t.kind === kind);
}

export function saveTemplate(t: ConstructionTemplate): void {
  writeAll([t, ...readAll().filter((x) => x.id !== t.id)]);
}

export function deleteTemplate(id: string): void {
  writeAll(readAll().filter((x) => x.id !== id));
}

export function isSystemTemplateId(id: string): boolean {
  return SYSTEM_TEMPLATES.some((t) => t.id === id);
}

export function isValidTemplate(obj: unknown): obj is ConstructionTemplate {
  if (typeof obj !== 'object' || obj === null) return false;
  const o = obj as Record<string, unknown>;
  return (
    typeof o.id === 'string' && o.id.length > 0 &&
    typeof o.name === 'string' && typeof o.description === 'string' &&
    (o.kind === 'terasa' || o.kind === 'ograja' || o.kind === 'stopnice' ||
      o.kind === 'fasada' || o.kind === 'balkon' || o.kind === 'nadstreshek') &&
    typeof o.inputs === 'object' && o.inputs !== null &&
    typeof o.ruleSetId === 'string'
  );
}
