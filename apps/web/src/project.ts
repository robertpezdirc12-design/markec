// Lokalna projektna persistenca (localStorage + JSON datoteke) — začasni sloj,
// dokler ne pride baza (cloud). Struktura je 1:1 z bodočo tabelo projects,
// zato migracija pomeni le zamenjo skladišča, ne sheme.

export interface DeckInputs {
  length: number; width: number; gap: number; joistSpacing: number;
  laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

export interface FenceInputs {
  length: number; height: number; postSpacing: number; railCount: number;
  slatSpacing: number; laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

export interface StairsInputs {
  totalRise: number; treadDepth: number; width: number;
  laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

export interface FasadaInputs {
  length: number; height: number; boardGap: number; battenSpacing: number;
  orientation: 'VERTICAL' | 'HORIZONTAL';
  laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

export interface BalkonInputs {
  length: number; width: number; boardGap: number; joistSpacing: number;
  railHeight: number; postSpacing: number; railCount: number; slatSpacing: number;
  laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

export interface NadstreshekInputs {
  length: number; depth: number; wallHeight: number; frontHeight: number;
  rafterSpacing: number; purlinSpacing: number; postSpacing: number;
  laborRate: number; transportKm: number; vatPct: number; marginPct: number;
}

/** Stanje enega koraka preveritvenega seznama montéra (BACKLOG C3 vzorec). */
export interface ChecklistItem {
  done: boolean;
  note: string;
}

export interface MarkecProject {
  id: string;
  kind: 'terasa' | 'ograja' | 'stopnice' | 'fasada' | 'balkon' | 'nadstreshek';
  name: string;
  ruleSetId: string;
  /** Vhodni parametri — model se vedno znova izračuna iz njih (jedro = vir resnice). */
  inputs: DeckInputs | FenceInputs | StairsInputs | FasadaInputs | BalkonInputs | NadstreshekInputs;
  savedAt: string; // ISO
}

const KEY = 'markec.projects.v1';

function readAll(): MarkecProject[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MarkecProject[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(list: MarkecProject[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // storage poln / nedostopen — tiho, UI pokaže sporočilo ob shranjevanju
  }
}

/** Vsi shranjeni projekti, najnovejši prej. */
export function listProjects(): MarkecProject[] {
  return readAll().sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
}

/** Shrani (ali posodobi po id). */
export function saveProject(p: MarkecProject): void {
  const rest = readAll().filter((x) => x.id !== p.id);
  writeAll([p, ...rest]);
}

export function deleteProject(id: string): void {
  writeAll(readAll().filter((x) => x.id !== id));
}

/** Preproga validacija uvoženega/probranega projekta. */
export function isValidProject(obj: unknown): obj is MarkecProject {
  if (typeof obj !== 'object' || obj === null) return false;
  const o = obj as Record<string, unknown>;
  return (
    (o.kind === 'terasa' || o.kind === 'ograja' || o.kind === 'stopnice' || o.kind === 'fasada' || o.kind === 'balkon' || o.kind === 'nadstreshek') &&
    typeof o.inputs === 'object' && o.inputs !== null &&
    typeof o.ruleSetId === 'string'
  );
}

/** Persistenca preveritvenega seznama po podpisu konstrukcije. */
function checklistKey(sig: string): string {
  return `markec.wo.checklist.${sig}`;
}

export function loadChecklist(sig: string): ChecklistItem[] | null {
  try {
    const raw = localStorage.getItem(checklistKey(sig));
    return raw ? (JSON.parse(raw) as ChecklistItem[]) : null;
  } catch {
    return null;
  }
}

export function saveChecklist(sig: string, items: ChecklistItem[]): void {
  try {
    localStorage.setItem(checklistKey(sig), JSON.stringify(items));
  } catch {
    // tiho
  }
}
