// @markec/types — shared domain types for Markec (WPC made-to-measure constructions)
// All linear dimensions are in INTEGER millimetres (product precision = 1 mm).

/** Material families. WPC is the MVP target; others are reserved for later expansion. */
export type MaterialFamily = 'WPC' | 'HPL' | 'ALU' | 'STEEL' | 'WOOD';

/** How a material price is expressed in the price catalog. */
export type PriceUnit = 'PER_M2' | 'PER_M' | 'PER_PIECE';

/**
 * A catalog profile / material (e.g. a WPC plank 90x14, a joist, a post).
 * Mirrors the `profiles` table in ARCHITECTURE.md §3.2.
 */
export interface Profile {
  id: string;
  code: string;
  name: string;
  /** Cross-section in mm, e.g. [90, 14] for a plank 90 wide x 14 high. */
  section_mm: [number, number];
  material: MaterialFamily;
  /** Standard stock-bar length in mm (used for nesting / cut planning). */
  length_std_mm: number;
  /** Linear weight in kg per metre. */
  weight_kg_m: number;
  active?: boolean;
}

/** A price entry in the (manually maintained) price catalog, per provider. */
export interface MaterialPrice {
  id: string;
  profileId: string;
  provider: string;
  /** Price value in the given currency. */
  priceValue: number;
  priceUnit: PriceUnit;
  currency: string;
  validFrom?: string;
  active?: boolean;
}

/** Waste / consumption rules per profile (manually maintained). */
export interface WasteRule {
  profileId: string;
  /** Percentage of waste added on top of net demand. */
  wastePct: number;
  /** Cut loss per cut in mm. */
  cutLossMm: number;
}

/** The kind of a constructed element (drives both BOM grouping and 3D coloring). */
export type ElementKind =
  | 'DECK_BOARD'      // terasna deska
  | 'JOIST'           // podkonstrukcija / nosilec
  | 'FRAME'           // robni profil / okvir
  | 'POST'            // steber ograje
  | 'RAIL'            // vodoravna letva / nosilec
  | 'SLAT'            // navpična letva
  | 'STEP_TREAD'      // stopnica (stopnice)
  | 'STRINGER'        // stranski nosilec stopnic
  | 'FASADA_BOARD'    // oblogovna deska fasade
  | 'BATTEN'          // rešetka / podkonstrukcija fasade
  | 'FASTENER'        // vijak / pritrdilo
  | 'FINISH'          // zaključni profil
  | 'OTHER';

export type LayerName =
  | 'SUBSTRUCTURE' | 'SURFACE' | 'FINISH' | 'FASTENERS' | 'FENCE' | 'NOTES';

/** A single placed element produced by the parametric kernel. */
export interface Element {
  id: string;
  kind: ElementKind;
  layer: LayerName;
  profileId: string;
  /** [length, width, height] in mm. */
  dims_mm: [number, number, number];
  /**
   * Length that is cut from a stock bar, in mm. For linear members
   * (board / joist / post / rail / slat / frame) this is the bar length;
   * for piece-counted items (fasteners) it is 0 and `qty` drives the BOM.
   */
  cutLengthMm: number;
  /** Position in the local model space, in mm. */
  position_mm: [number, number, number];
  rotation?: [number, number, number];
  /** Number of identical pieces. */
  qty: number;
}

/** Aggregated bill of materials, one line per profile. */
export interface BomLine {
  profileId: string;
  code: string;
  name: string;
  qty: number;
  totalMm: number;
  totalM2: number;
  wastePct: number;
  priceRefId?: string;
}

export interface BOM {
  lines: BomLine[];
  /** Net (pre-waste) demand totals. */
  totals: { pieces: number; totalMm: number; totalM2: number };
  /** Rules and prices snapshot used to build it. */
  wasteRules: WasteRule[];
  prices: MaterialPrice[];
  currency: string;
}

/** A cut-optimization (nesting) plan over stock bars. */
export interface NestingLine {
  profileId: string;
  /** Pieces that fit on a single stock bar, as cut intervals [startMm, endMm]. */
  cuts: Array<{ start: number; end: number }>;
  piecesPerBar: number;
}
export interface NestingPlan {
  profileId: string;
  stockBarMm: number;
  piecesNeeded: number;
  barsNeeded: number;
  utilizationPct: number;
  lines: NestingLine[];
}

// ---------------------------------------------------------------------------
// Construction rule sets (rule_set) — SEPARATE from waste_rules.
// rule_set defines CONSTRUCTION constraints; waste_rules define consumption.
// The system must never present rule_set checks as a static (structural) assessment.
// ---------------------------------------------------------------------------

/** Which market/standard a rule set belongs to. */
export type RuleSetId = string; // sistemski 'SI'/'EU'/'CUSTOM' + uporabniški seti (D5)

/** A single machine-checkable construction rule the kernel can evaluate. */
export interface ConstructionRule {
  id: string;
  /** What the kernel checks. */
  kind:
    | 'MAX_JOIST_SPACING'
    | 'MIN_FENCE_HEIGHT'
    | 'MAX_SLAT_SPACING'
    | 'MAX_BOARD_SPAN'
    | 'MAX_RISER_HEIGHT' // stopnice: največja višina stopnje (pravilo udobja/varnosti)
    | 'MAX_BATTEN_SPACING' // fasada: največji razmik rešetke (podkonstrukcije)
    | 'MIN_RAILING_HEIGHT' // balkon: najmanjša višina ograje (varnost padca)
    | 'MAX_RAFTER_SPACING' // nadstrešek: največji razmik špirovcev
    | 'CUSTOM';
  /** Limit in mm (interpretation depends on kind). */
  limitMm?: number;
  /** Human-readable rule text, quoted in warnings. */
  description: string;
  severity: 'INFO' | 'WARNING';
}

/**
 * A versioned, approved set of construction rules (allowed spacings and
 * dimensions, profile limits, manufacturer instructions, warnings).
 * Carries its source, version, validity date and the approving person so a
 * warning can always cite where the rule comes from.
 */
export interface RuleSet {
  id: RuleSetId;
  /** Display name, e.g. 'Slovenija', 'Evropska pravila', 'Lastna pravila'. */
  name: string;
  /** Where the rules come from (standard, document, manufacturer sheet). */
  source: string;
  version: string;
  /** ISO date from which the set is valid. */
  validFrom: string;
  /** Person who approved the set (potrditev odgovorne osebe). */
  approvedBy?: string;
  rules: ConstructionRule[];
  /** Manufacturer instructions carried with the set (navodila proizvajalca). */
  manufacturerNotes?: string[];
}

/** Fixed disclaimer attached to every generated model. */
export const STATIC_ASSESSMENT_DISCLAIMER =
  'Izračun je geometrijski in materialni (pravila, mere, kosovnica). Ne nadomešča statične presoje objekta.';

// ---------------------------------------------------------------------------
// Parametric construction specs (the "param_spec" of a CAD model)
// ---------------------------------------------------------------------------

/** Parameters for a WPC deck (terasa). All values in mm / per-metre units. */
export interface DeckParams {
  type: 'DECK';
  length: number;     // span in mm (direction the boards run along)
  width: number;      // mm (direction boards are laid across)
  boardGap: number;   // edge-to-edge gap between boards, mm
  joistSpacing: number; // center-to-center spacing of joists, mm
  joistSpan: 'WIDTH' | 'LENGTH'; // which direction joists span
  screwSpacingMm: number;  // fastener spacing along a member, mm
  hasFrame: boolean;  // add perimeter frame
  frameProfileId?: string;
  boardProfileId: string;
  joistProfileId: string;
  fastenerProfileId: string;
}

/** Parameters for a fence (ograja). All values in mm. */
export interface FenceParams {
  type: 'FENCE';
  length: number;      // run length, mm
  height: number;      // post/slat height, mm
  postSpacing: number; // center-to-center spacing between posts, mm
  postCount?: number;  // explicit post count (overrides postSpacing)
  railCount: number;   // horizontal rails between posts
  slatSpacing: number; // center-to-center spacing of vertical slats, mm
  postProfileId: string;
  railProfileId: string;
  slatProfileId: string;
  fastenerProfileId: string;
}

/** Parameters for stairs (stopnice). All values in mm. */
export interface StairsParams {
  type: 'STAIRS';
  /** Height between finished floor levels, mm. */
  totalRise: number;
  /** Horizontal depth of each tread (stopnični globine), mm. */
  treadDepth: number;
  /** Width of the staircase, mm. */
  width: number;
  stepProfileId: string;     // tread board profile
  stringerProfileId: string; // side carrier profile
  fastenerProfileId: string;
}

/** Parameters for a facade cladding (fasada). All values in mm. */
export interface FasadaParams {
  type: 'FASADA';
  /** Width of the facade wall, mm (horizontal span in elevation). */
  length: number;
  /** Height of the facade, mm (vertical span in elevation, 0 = ground). */
  height: number;
  /** Edge-to-edge gap between cladding boards (ventilation/expansion), mm. */
  boardGap: number;
  /** Direction of the cladding boards. */
  orientation: 'VERTICAL' | 'HORIZONTAL';
  /** Center-to-center spacing of substructure battens (rešetka), mm. */
  battenSpacing: number;
  boardProfileId: string;
  battenProfileId: string;
  fastenerProfileId: string;
}

/** Parameters for a balcony (balkon): plate + railing on the 3 open edges. All values in mm. */
export interface BalkonParams {
  type: 'BALKON';
  /** Span along the building facade, mm (plate boards run along it). */
  length: number;
  /** Projection depth from the facade, mm (facade side y=0 is closed). */
  width: number;
  /** Edge-to-edge gap between plate boards, mm. */
  boardGap: number;
  /** Center-to-center spacing of plate joists, mm. */
  joistSpacing: number;
  /** Railing height above the plate surface, mm. */
  railHeight: number;
  /** Center-to-center spacing of railing posts, mm. */
  postSpacing: number;
  /** Horizontal rails per bay. */
  railCount: number;
  /** Center-to-center spacing of vertical slats, mm. */
  slatSpacing: number;
  plateBoardProfileId: string;
  joistProfileId: string;
  postProfileId: string;
  railProfileId: string;
  slatProfileId: string;
  fastenerProfileId: string;
}

/** Parameters for a lean-to canopy (nadstrešek). All values in mm. */
export interface NadstreshekParams {
  type: 'NADSTRESHEK';
  /** Span along the building facade, mm. */
  length: number;
  /** Projection depth from the facade, mm. */
  depth: number;
  /** Attachment height at the wall, mm (must exceed frontHeight for slope). */
  wallHeight: number;
  /** Height of the front edge (= post height), mm. */
  frontHeight: number;
  /** Center-to-center spacing of rafters (špirovci) along length, mm. */
  rafterSpacing: number;
  /** Center-to-center spacing of purlins (prečne letve) along depth, mm. */
  purlinSpacing: number;
  /** Center-to-center spacing of front posts along length, mm. */
  postSpacing: number;
  rafterProfileId: string;
  purlinProfileId: string;
  postProfileId: string;
  wallPlateProfileId: string;
  fastenerProfileId: string;
}

export type ConstructionParams = DeckParams | FenceParams | StairsParams | FasadaParams | BalkonParams | NadstreshekParams;

/** The result of running the parametric kernel. */
export interface GeneratedModel {
  params: ConstructionParams;
  elements: Element[];
  bom: BOM;
  warnings: string[];
  /** Fixed disclaimers — always present, never implied away. */
  disclaimers: string[];
  /** Rule set applied during generation, if any (with source/version). */
  ruleSet?: RuleSet;
}

/** Labor effort definition used by the calc engine. */
export interface LaborModel {
  /** Labour hours per m² of surface, by element kind. */
  hoursPerM2: Partial<Record<ElementKind, number>>;
  /** Hourly rate in the given currency. */
  ratePerHour: number;
}

/** Per-tenant calculation settings (VAT, currency, default margin) — the "rocno" decision. */
export interface CalcSettings {
  currency: string;
  vatPct: number;
  defaultMarginPct: number;
  /** Price per km of transport, in the given currency. */
  transportPerKm?: number;
}

/** A fully computed quote (price snapshot for a BOM under a tenant's settings). */
export interface Quote {
  currency: string;
  materialCost: number;
  laborHours: number;
  installCost: number;
  transport: number;
  extras: Record<string, number>;
  subtotal: number;
  marginPct: number;
  marginAmount: number;
  net: number;
  vatPct: number;
  vat: number;
  gross: number;
}
