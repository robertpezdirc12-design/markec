// @markec/cad-kernel — parametric WPC construction generator.
// Turns a parametric spec (mm) into placed elements. A separate `bom` module
// aggregates elements into a bill of materials. Autonomous, pure logic.

import type {
  BalkonParams,
  ConstructionParams,
  DeckParams,
  Element,
  FasadaParams,
  FenceParams,
  NadstreshekParams,
  Profile,
  RuleSet,
  StairsParams,
} from '@markec/types';

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}`;
}

/** Snap a dimension to whole millimetres (product precision = 1 mm). */
export function mm(v: number): number {
  return Math.round(v);
}

/** Count of items that fit a span at a center-to-center spacing (min 1). */
function countAlong(span: number, spacing: number): number {
  if (spacing <= 0) throw new Error('spacing must be > 0');
  if (span <= 0) return 0;
  return Math.max(1, Math.floor(span / spacing) + 1);
}

/** A catalog resolver: look up a profile's cross-section [width, height] in mm. */
export type SectionResolver = (profileId: string) => [number, number];

/** Build a SectionResolver from a profile catalog. */
export function resolveSections(catalog: Profile[]): SectionResolver {
  const map = new Map(catalog.map((p) => [p.id, p]));
  return (id: string) => {
    const p = map.get(id);
    if (!p) throw new Error(`Unknown profile id "${id}" — not in catalog`);
    return [p.section_mm[0], p.section_mm[1]];
  };
}

interface ElementInit {
  kind: Element['kind'];
  layer: Element['layer'];
  profileId: string;
  /** Length cut from a stock bar, mm. 0 => piece-counted (fasteners). */
  cutLengthMm: number;
  position_mm: [number, number, number];
  qty?: number;
}

function makeElement(prefix: string, init: ElementInit, section: SectionResolver): Element {
  const [w, h] = section(init.profileId);
  const linear = init.cutLengthMm > 0;
  const dims: [number, number, number] = linear ? [init.cutLengthMm, w, h] : [0, 0, 0];
  return {
    id: nextId(prefix),
    kind: init.kind,
    layer: init.layer,
    profileId: init.profileId,
    dims_mm: dims,
    cutLengthMm: init.cutLengthMm,
    position_mm: init.position_mm,
    qty: init.qty ?? 1,
  };
}

// ---------------------------------------------------------------------------
// Deck (terasa)
// ---------------------------------------------------------------------------

export interface DeckResult {
  elements: Element[];
  warnings: string[];
  boardCount: number;
  joistCount: number;
  unusedMm: number;
}

export function generateDeck(p: DeckParams, section: SectionResolver): DeckResult {
  const els: Element[] = [];
  const warnings: string[] = [];
  const [bW] = section(p.boardProfileId);
  const [jH] = section(p.joistProfileId);

  const length = mm(p.length);
  const width = mm(p.width);

  const pitch = p.boardGap + bW;
  if (pitch <= 0) throw new Error('board pitch must be > 0 (boardGap + section[0])');
  const boardCount = Math.max(1, Math.floor(width / pitch) + 1);
  const usedSpan = (boardCount - 1) * pitch;
  const unusedMm = Math.max(0, width - usedSpan);

  // 1) Surface boards
  for (let i = 0; i < boardCount; i++) {
    els.push(
      makeElement('board', {
        kind: 'DECK_BOARD',
        layer: 'SURFACE',
        profileId: p.boardProfileId,
        cutLengthMm: length,
        position_mm: [0, i * pitch, 0],
      }, section),
    );
  }

  // 2) Substructure joists
  const spanAcross = p.joistSpan === 'WIDTH' ? length : width;
  const joistRun = p.joistSpan === 'WIDTH' ? width : length;
  const joistCount = countAlong(spanAcross, p.joistSpacing);
  for (let i = 0; i < joistCount; i++) {
    const offset = mm(i * p.joistSpacing);
    const pos: [number, number, number] =
      p.joistSpan === 'WIDTH' ? [0, offset, -jH] : [offset, 0, -jH];
    els.push(
      makeElement('joist', {
        kind: 'JOIST',
        layer: 'SUBSTRUCTURE',
        profileId: p.joistProfileId,
        cutLengthMm: joistRun,
        position_mm: pos,
      }, section),
    );
  }

  // 3) Perimeter frame
  if (p.hasFrame && p.frameProfileId) {
    const [fW] = section(p.frameProfileId);
    els.push(
      makeElement('frameN', { kind: 'FRAME', layer: 'FINISH', profileId: p.frameProfileId, cutLengthMm: length + 2 * fW, position_mm: [0, -fW, -jH] }, section),
      makeElement('frameS', { kind: 'FRAME', layer: 'FINISH', profileId: p.frameProfileId, cutLengthMm: length + 2 * fW, position_mm: [0, width + fW, -jH] }, section),
      makeElement('frameW', { kind: 'FRAME', layer: 'FINISH', profileId: p.frameProfileId, cutLengthMm: width, position_mm: [-fW, 0, -jH] }, section),
      makeElement('frameE', { kind: 'FRAME', layer: 'FINISH', profileId: p.frameProfileId, cutLengthMm: width, position_mm: [length + fW, 0, -jH] }, section),
    );
  }

  // 4) Fasteners — 4 per m² of board surface.
  const surfaceM2 = (boardCount * bW * length) / 1e6;
  const fastenerCount = Math.max(0, Math.round(surfaceM2 * 4));
  if (fastenerCount > 0) {
    els.push(
      makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fastenerCount }, section),
    );
  }

  // 5) Warnings — splošne hevristike (brez trditve o statiki)
  if (unusedMm >= 10 && unusedMm < bW) {
    warnings.push(`Opozorilo: od skupne širine ${width} mm ostane ${unusedMm} mm — dodaj desko ali prilagodi razmik.`);
  }
  if (p.joistSpan === 'WIDTH' && p.joistSpacing > 400) {
    warnings.push(`Opozorilo (splošna hevristika): razmik nosilcev > 400 mm — preverite uveljavljen rule_set ali prilagodite razmik.`);
  }

  return { elements: els, warnings, boardCount, joistCount, unusedMm };
}

// ---------------------------------------------------------------------------
// Fence (ograja)
// ---------------------------------------------------------------------------

export interface FenceResult {
  elements: Element[];
  warnings: string[];
  postCount: number;
  slatCount: number;
}

export function generateFence(p: FenceParams, section: SectionResolver): FenceResult {
  const els: Element[] = [];
  const warnings: string[] = [];
  const [postW] = section(p.postProfileId);

  const length = mm(p.length);
  const height = mm(p.height);

  // Posts
  const postCount = p.postCount && p.postCount > 0 ? p.postCount : countAlong(length, p.postSpacing);
  for (let i = 0; i < postCount; i++) {
    const x = postCount === 1 ? length / 2 : (length / (postCount - 1)) * i;
    els.push(
      makeElement('post', { kind: 'POST', layer: 'FENCE', profileId: p.postProfileId, cutLengthMm: height, position_mm: [mm(x), 0, 0] }, section),
    );
  }

  // Horizontal rails between consecutive posts
  const bays = Math.max(0, postCount - 1);
  const bayLen = postCount === 1 ? length : length / (postCount - 1);
  for (let s = 0; s < bays; s++) {
    const x0 = postCount === 1 ? 0 : (length / (postCount - 1)) * s;
    const startX = mm(x0 + postW / 2);
    const segLen = mm(bayLen);
    for (let r = 0; r < p.railCount; r++) {
      const yOff = p.railCount === 1 ? height / 2 : (height / (p.railCount + 1)) * (r + 1);
      els.push(
        makeElement('rail', { kind: 'RAIL', layer: 'FENCE', profileId: p.railProfileId, cutLengthMm: segLen, position_mm: [startX, mm(yOff), 0] }, section),
      );
    }
  }

  // Vertical slats, one row per bay. A slat is vertical: cut from stock to the
  // fence height, so its cut length == fence height (priced PER_M).
  let slatCount = 0;
  for (let s = 0; s < bays; s++) {
    const x0 = postCount === 1 ? 0 : (length / (postCount - 1)) * s;
    const n = countAlong(bayLen, p.slatSpacing);
    slatCount += n;
    for (let i = 0; i < n; i++) {
      const x = mm(x0 + i * p.slatSpacing);
      els.push(
        makeElement('slat', { kind: 'SLAT', layer: 'FENCE', profileId: p.slatProfileId, cutLengthMm: height, position_mm: [x, 0, 0] }, section),
      );
    }
  }

  // Fasteners: per slat + per rail end + per post.
  const fasteners = slatCount + bays * p.railCount * 2 + postCount * 4;
  if (fasteners > 0) {
    els.push(
      makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fasteners }, section),
    );
  }

  if (height < 800) {
    warnings.push(`Opozorilo (splošna hevristika): višina ograje < 800 mm — preverite uveljavljen rule_set ali predpise.`);
  }
  if (p.slatSpacing > 100) {
    warnings.push(`Opozorilo (splošna hevristika): razmik letva ${p.slatSpacing} mm — preverite uveljavljen rule_set ali zahteve proizvajalca.`);
  }

  return { elements: els, warnings, postCount, slatCount };
}

// ---------------------------------------------------------------------------
// rule_set — konstrukcijska pravila (LOČENO od waste_rules, ki so za odpad/porabo)
// Vsak warning citira vir pravila: id, različico, vir, veljavnost, potrditev.
// Sistem NIKOLI ne prikazuje teh preverjanj kot statične presoje objekta.
// ---------------------------------------------------------------------------

/** Format a rule-set citation header so every warning is traceable to its source. */
function ruleSetHeader(rs: RuleSet): string {
  const approval = rs.approvedBy ? `potrdil: ${rs.approvedBy}` : 'NEPOTRJEN (manjka potrditev odgovorne osebe)';
  return `[rule_set ${rs.id} v${rs.version} — ${rs.source}, velja od ${rs.validFrom}, ${approval}]`;
}

/**
 * Evaluate a versioned RuleSet against construction params and emit
 * cited, non-static warnings. Purely geometric/material checks.
 * `ctx` carries derived kernel values (e.g. stairs riser height) that rules
 * reference but that are not raw params.
 */
export function checkRuleSet(
  params: ConstructionParams,
  rs: RuleSet,
  ctx: { riserHeightMm?: number } = {},
): string[] {
  const head = ruleSetHeader(rs);
  const out: string[] = [];
  for (const rule of rs.rules) {
    const limit = rule.limitMm;
    switch (rule.kind) {
      case 'MAX_JOIST_SPACING':
        if (params.type === 'DECK' && limit !== undefined && params.joistSpacing > limit) {
          out.push(
            `${head} ${rule.id}: razmik podkonstrukcije ${params.joistSpacing} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MIN_FENCE_HEIGHT':
        if (params.type === 'FENCE' && limit !== undefined && params.height < limit) {
          out.push(
            `${head} ${rule.id}: višina ograje ${params.height} mm je pod zahtevanimi ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MAX_SLAT_SPACING':
        if (params.type === 'FENCE' && limit !== undefined && params.slatSpacing > limit) {
          out.push(
            `${head} ${rule.id}: razmik letva ${params.slatSpacing} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MAX_BOARD_SPAN':
        // Razpetina deske med sosednjimi nosilci = joistSpacing.
        if (params.type === 'DECK' && limit !== undefined && params.joistSpacing > limit) {
          out.push(
            `${head} ${rule.id}: razpetina deske med nosilci ${params.joistSpacing} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MAX_RISER_HEIGHT':
        if (params.type === 'STAIRS' && limit !== undefined && ctx.riserHeightMm !== undefined && ctx.riserHeightMm > limit) {
          out.push(
            `${head} ${rule.id}: višina stopnje ${ctx.riserHeightMm} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MAX_BATTEN_SPACING':
        if (params.type === 'FASADA' && limit !== undefined && params.battenSpacing > limit) {
          out.push(
            `${head} ${rule.id}: razmik rešetke fasade ${params.battenSpacing} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MIN_RAILING_HEIGHT':
        if (params.type === 'BALKON' && limit !== undefined && params.railHeight < limit) {
          out.push(
            `${head} ${rule.id}: višina balkonske ograje ${params.railHeight} mm je pod zahtevanimi ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'MAX_RAFTER_SPACING':
        if (params.type === 'NADSTRESHEK' && limit !== undefined && params.rafterSpacing > limit) {
          out.push(
            `${head} ${rule.id}: razmik špirovcev ${params.rafterSpacing} mm presega največ ${limit} mm — ${rule.description}`,
          );
        }
        break;
      case 'CUSTOM':
        // Pravilo po meri ni strojno preverljivo — zahteva ročno potrditev.
        out.push(`${head} ${rule.id}: pravilo po meri zahteva ročno preveritev — ${rule.description}`);
        break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stairs (stopnice)
// ---------------------------------------------------------------------------

export interface StairsResult {
  elements: Element[];
  warnings: string[];
  /** Number of steps (= number of treads). */
  stepCount: number;
  /** Exact rise per step in mm (may be fractional; positions use exact values). */
  riserHeightMm: number;
  /** Cut length of each side stringer (slope hypotenuse), mm. */
  stringerLengthMm: number;
}

/**
 * Comfort riser target: stepCount = round(totalRise / 175). The riser is then
 * totalRise / stepCount EXACTLY (not rounded) so the stairs sum to the total
 * rise; individual tread positions round to whole mm.
 */
export const STAIRS_TARGET_RISER_MM = 175;

export function generateStairs(p: StairsParams, section: SectionResolver): StairsResult {
  const els: Element[] = [];
  const warnings: string[] = [];
  const [sW] = section(p.stepProfileId);

  const rise = p.totalRise;
  if (rise <= 0) throw new Error('totalRise must be > 0');
  if (p.treadDepth <= 0) throw new Error('treadDepth must be > 0');
  if (p.width <= 0) throw new Error('width must be > 0');

  const stepCount = Math.max(1, Math.round(rise / STAIRS_TARGET_RISER_MM));
  const riserHeight = rise / stepCount; // exact, may be fractional
  const riserHeightMm = Math.round(riserHeight);
  const treadDepth = mm(p.treadDepth);
  const width = mm(p.width);

  // 1) Treads — one board per step, full width, cut to width.
  for (let i = 0; i < stepCount; i++) {
    els.push(
      makeElement('tread', {
        kind: 'STEP_TREAD',
        layer: 'SURFACE',
        profileId: p.stepProfileId,
        cutLengthMm: width,
        position_mm: [mm(i * p.treadDepth), 0, mm(i * riserHeight)],
      }, section),
    );
  }

  // 2) Side stringers — hypotenuse over the whole run.
  const run = stepCount * treadDepth;
  const stringerLengthMm = Math.round(Math.sqrt(run * run + rise * rise));
  els.push(
    makeElement('stringer', {
      kind: 'STRINGER',
      layer: 'SUBSTRUCTURE',
      profileId: p.stringerProfileId,
      cutLengthMm: stringerLengthMm,
      position_mm: [0, -sW, 0],
    }, section),
    makeElement('stringer', {
      kind: 'STRINGER',
      layer: 'SUBSTRUCTURE',
      profileId: p.stringerProfileId,
      cutLengthMm: stringerLengthMm,
      position_mm: [0, width, 0],
    }, section),
  );

  // 3) Fasteners — 4 per tread.
  const fasteners = stepCount * 4;
  els.push(
    makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fasteners }, section),
  );

  // 4) Warnings — splošne hevristike (nikoli statična presoja).
  if (riserHeightMm > 200) {
    warnings.push(`Opozorilo (splošna hevristika): višina stopnje ${riserHeightMm} mm > 200 mm — preverite uveljavljen rule_set ali zmanjšajte višinsko razliko.`);
  }
  if (riserHeightMm < 120) {
    warnings.push(`Opozorilo (splošna hevristika): višina stopnje ${riserHeightMm} mm < 120 mm — preverite udobje hoje (2·višina + globina = 600–650 mm).`);
  }
  if (p.treadDepth < 250) {
    warnings.push(`Opozorilo (splošna hevristika): globina stopnične površine ${p.treadDepth} mm < 250 mm — preverite uveljavljen rule_set.`);
  }

  return { elements: els, warnings, stepCount, riserHeightMm, stringerLengthMm };
}

// ---------------------------------------------------------------------------
// Facade (fasada)
// ---------------------------------------------------------------------------

export interface FasadaResult {
  elements: Element[];
  warnings: string[];
  boardCount: number;
  battenCount: number;
}

/**
 * Facade cladding: boards perpendicular to battens (rešetka).
 * - VERTICAL boards: cut = height, one per pitch along length; horizontal
 *   battens behind, cut = length, spaced by battenSpacing along height.
 * - HORIZONTAL boards: cut = length, one per pitch along height; vertical
 *   battens behind, cut = height, spaced by battenSpacing along length.
 * Fasteners (clips): one per board/batten crossing.
 */
export function generateFasada(p: FasadaParams, section: SectionResolver): FasadaResult {
  const els: Element[] = [];
  const warnings: string[] = [];
  const [bW] = section(p.boardProfileId);

  const length = mm(p.length);
  const height = mm(p.height);
  if (length <= 0 || height <= 0) throw new Error('facade length and height must be > 0');

  const pitch = p.boardGap + bW;
  if (pitch <= 0) throw new Error('board pitch must be > 0 (boardGap + section[0])');
  const vertical = p.orientation === 'VERTICAL';

  // 1) Cladding boards.
  const boardSpan = vertical ? length : height;
  const boardCount = countAlong(boardSpan, pitch);
  for (let i = 0; i < boardCount; i++) {
    const off = mm(i * pitch);
    els.push(
      makeElement('fasboard', {
        kind: 'FASADA_BOARD',
        layer: 'SURFACE',
        profileId: p.boardProfileId,
        cutLengthMm: vertical ? height : length,
        position_mm: vertical ? [off, 0, 0] : [0, off, 0],
      }, section),
    );
  }

  // 2) Battens (rešetka) behind the boards, perpendicular to them.
  const battenSpan = vertical ? height : length;
  const battenCount = countAlong(battenSpan, p.battenSpacing);
  for (let i = 0; i < battenCount; i++) {
    const off = mm(i * p.battenSpacing);
    els.push(
      makeElement('batten', {
        kind: 'BATTEN',
        layer: 'SUBSTRUCTURE',
        profileId: p.battenProfileId,
        cutLengthMm: vertical ? length : height,
        position_mm: vertical ? [0, off, 0] : [off, 0, 0],
      }, section),
    );
  }

  // 3) Fasteners — one clip/screw per board x batten crossing.
  const fasteners = boardCount * battenCount;
  if (fasteners > 0) {
    els.push(
      makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fasteners }, section),
    );
  }

  // 4) Warnings — splošne hevristike (nikoli statična presoja).
  if (p.boardGap < 2) {
    warnings.push(`Opozorilo (splošna hevristika): razmik oblogovnih desk ${p.boardGap} mm < 2 mm — deske se raztegujejo, preverite navodila proizvajalca.`);
  }
  if (p.battenSpacing > 600) {
    warnings.push(`Opozorilo (splošna hevristika): razmik rešetke ${p.battenSpacing} mm > 600 mm — preverite uveljavljen rule_set ali navodila proizvajalca.`);
  }

  return { elements: els, warnings, boardCount, battenCount };
}

// ---------------------------------------------------------------------------
// Balcony (balkon) — plate + railing on the 3 open edges (facade side closed)
// ---------------------------------------------------------------------------

export interface BalkonResult {
  elements: Element[];
  warnings: string[];
  boardCount: number;
  postCount: number;
  slatCount: number;
}

/**
 * Balcony = WPC plate (boards + joists, deck logic) + railing along the three
 * open edges (front y=width and both side edges x=0/x=length). The facade side
 * (y=0) is closed — no posts there. Corner posts are shared between edges.
 * Plate boards run along `length`; joists span across `width`.
 */
export function generateBalkon(p: BalkonParams, section: SectionResolver): BalkonResult {
  const els: Element[] = [];
  const warnings: string[] = [];
  const [bW] = section(p.plateBoardProfileId);
  const [postW] = section(p.postProfileId);

  const length = mm(p.length);
  const width = mm(p.width);
  if (length <= 0 || width <= 0) throw new Error('balcony length and width must be > 0');
  if (p.railHeight <= 0) throw new Error('railHeight must be > 0');

  // 1) Plate boards — run along length, stacked across width (deck logic).
  const pitch = p.boardGap + bW;
  if (pitch <= 0) throw new Error('board pitch must be > 0 (boardGap + section[0])');
  const boardCount = Math.max(1, Math.floor(width / pitch) + 1);
  for (let i = 0; i < boardCount; i++) {
    els.push(
      makeElement('plate', {
        kind: 'DECK_BOARD',
        layer: 'SURFACE',
        profileId: p.plateBoardProfileId,
        cutLengthMm: length,
        position_mm: [0, mm(i * pitch), 0],
      }, section),
    );
  }

  // 2) Plate joists — span across width, spaced along length.
  const joistCount = countAlong(length, p.joistSpacing);
  for (let i = 0; i < joistCount; i++) {
    els.push(
      makeElement('joist', {
        kind: 'JOIST',
        layer: 'SUBSTRUCTURE',
        profileId: p.joistProfileId,
        cutLengthMm: width,
        position_mm: [mm(i * p.joistSpacing), 0, 0],
      }, section),
    );
  }

  // 3) Railing posts on the 3 open edges (min 2 per edge so corners exist).
  const nf = Math.max(2, countAlong(length, p.postSpacing));   // front edge (y = width)
  const ns = Math.max(2, countAlong(width, p.postSpacing));    // side edges (x = 0 / x = length)
  const postCount = nf + 2 * (ns - 1);
  const heights = p.railCount > 0
    ? Array.from({ length: p.railCount }, (_, r) => mm((p.railHeight / (p.railCount + 1)) * (r + 1)))
    : [];

  let railCount = 0;
  let slatCount = 0;

  const addPost = (x: number, y: number) =>
    els.push(
      makeElement('post', { kind: 'POST', layer: 'FENCE', profileId: p.postProfileId, cutLengthMm: mm(p.railHeight), position_mm: [mm(x), mm(y), 0] }, section),
    );

  // Front edge: posts evenly along length, incl. both front corners.
  const frontBays: Array<{ x0: number; seg: number }> = [];
  for (let i = 0; i < nf; i++) addPost((length / (nf - 1)) * i, width);
  for (let s = 0; s < nf - 1; s++) {
    frontBays.push({ x0: (length / (nf - 1)) * s, seg: mm(length / (nf - 1)) });
  }

  // Side edges: posts at y_j for j = 0..ns-2 (corner at y = width comes from the front run).
  const sideBaysPerEdge: Array<{ y0: number; seg: number }> = [];
  for (let j = 0; j < ns - 1; j++) {
    sideBaysPerEdge.push({ y0: (width / (ns - 1)) * j, seg: mm(width / (ns - 1)) });
    addPost(0, (width / (ns - 1)) * j);
    addPost(length, (width / (ns - 1)) * j);
  }

  // 4) Rails per bay at railCount heights (height offset lives in z — the
  //    balcony top view uses y as the projection-depth direction).
  for (const bay of frontBays) {
    for (const yOff of heights) {
      els.push(
        makeElement('rail', { kind: 'RAIL', layer: 'FENCE', profileId: p.railProfileId, cutLengthMm: bay.seg, position_mm: [mm(bay.x0 + postW / 2), width, yOff] }, section),
      );
      railCount += 1;
    }
  }
  for (const xEdge of [0, length]) {
    for (const bay of sideBaysPerEdge) {
      for (const yOff of heights) {
        els.push(
          makeElement('rail', { kind: 'RAIL', layer: 'FENCE', profileId: p.railProfileId, cutLengthMm: bay.seg, position_mm: [mm(xEdge), mm(bay.y0 + postW / 2), yOff] }, section),
        );
        railCount += 1;
      }
    }
  }

  // 5) Vertical slats per bay.
  for (const bay of frontBays) {
    const n = countAlong(bay.seg, p.slatSpacing);
    slatCount += n;
    for (let i = 0; i < n; i++) {
      els.push(
        makeElement('slat', { kind: 'SLAT', layer: 'FENCE', profileId: p.slatProfileId, cutLengthMm: mm(p.railHeight), position_mm: [mm(bay.x0 + i * p.slatSpacing), width, 0] }, section),
      );
    }
  }
  for (const xEdge of [0, length]) {
    for (const bay of sideBaysPerEdge) {
      const n = countAlong(bay.seg, p.slatSpacing);
      slatCount += n;
      for (let i = 0; i < n; i++) {
        els.push(
          makeElement('slat', { kind: 'SLAT', layer: 'FENCE', profileId: p.slatProfileId, cutLengthMm: mm(p.railHeight), position_mm: [mm(xEdge), mm(bay.y0 + i * p.slatSpacing), 0] }, section),
        );
      }
    }
  }

  // 6) Fasteners — slats + 2 per rail + 4 per post (fence pattern).
  const fasteners = slatCount + railCount * 2 + postCount * 4;
  if (fasteners > 0) {
    els.push(
      makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fasteners }, section),
    );
  }

  // 7) Warnings — splošne hevristike (nikoli statična presoja).
  if (p.slatSpacing > 100) {
    warnings.push(`Opozorilo (splošna hevristika): razmik letva balkonske ograje ${p.slatSpacing} mm — preverite uveljavljen rule_set (varnost otrok).`);
  }
  if (p.joistSpacing > 400) {
    warnings.push(`Opozorilo (splošna hevristika): razmik nosilcev plošče > 400 mm — preverite uveljavljen rule_set ali prilagodite razmik.`);
  }

  return { elements: els, warnings, boardCount, postCount, slatCount };
}

// ---------------------------------------------------------------------------
// Canopy (nadstrešek) — lean-to roof over the entrance / terrace
// ---------------------------------------------------------------------------

export interface NadstreshekResult {
  elements: Element[];
  warnings: string[];
  rafterCount: number;
  purlinCount: number;
  postCount: number;
  /** Slope drop over depth as a percentage (water drainage). */
  slopePct: number;
  /** Rafter cut length (slope hypotenuse), mm. */
  rafterLengthMm: number;
}

/**
 * Lean-to canopy attached to a wall on one side:
 * - wall plate (FRAME) at wallHeight along the facade,
 * - rafters (JOIST) running down the slope, cut to the hypotenuse,
 * - purlins (RAIL) parallel to the facade, z following the slope,
 * - front posts (POST) at frontHeight supporting the front edge.
 * Geometry: x along facade, y = depth from wall, z = height.
 */
export function generateNadstreshek(p: NadstreshekParams, section: SectionResolver): NadstreshekResult {
  const els: Element[] = [];
  const warnings: string[] = [];

  const length = mm(p.length);
  const depth = mm(p.depth);
  if (length <= 0 || depth <= 0) throw new Error('canopy length and depth must be > 0');
  if (p.frontHeight <= 0 || p.wallHeight <= 0) throw new Error('wallHeight and frontHeight must be > 0');

  const drop = p.wallHeight - p.frontHeight;
  const slopePct = Math.round((drop / depth) * 1000) / 10;
  const rafterLengthMm = mm(Math.sqrt(depth * depth + drop * drop));

  // 1) Wall attachment plate along the facade.
  els.push(
    makeElement('wallplate', {
      kind: 'FRAME',
      layer: 'FINISH',
      profileId: p.wallPlateProfileId,
      cutLengthMm: length,
      position_mm: [0, 0, mm(p.wallHeight)],
    }, section),
  );

  // 2) Rafters — perpendicular to the facade, down the slope.
  const rafterCount = countAlong(length, p.rafterSpacing);
  for (let i = 0; i < rafterCount; i++) {
    els.push(
      makeElement('rafter', {
        kind: 'JOIST',
        layer: 'SUBSTRUCTURE',
        profileId: p.rafterProfileId,
        cutLengthMm: rafterLengthMm,
        position_mm: [mm(i * p.rafterSpacing), 0, mm(p.wallHeight)],
      }, section),
    );
  }

  // 3) Purlins — parallel to the facade, height following the slope.
  const purlinCount = countAlong(depth, p.purlinSpacing);
  for (let j = 0; j < purlinCount; j++) {
    const y = mm(j * p.purlinSpacing);
    const z = mm(p.wallHeight - y * (drop / depth));
    els.push(
      makeElement('purlin', {
        kind: 'RAIL',
        layer: 'SUBSTRUCTURE',
        profileId: p.purlinProfileId,
        cutLengthMm: length,
        position_mm: [0, y, z],
      }, section),
    );
  }

  // 4) Front posts (min 2 so corners exist).
  const postCount = Math.max(2, countAlong(length, p.postSpacing));
  for (let i = 0; i < postCount; i++) {
    const x = postCount === 1 ? length / 2 : (length / (postCount - 1)) * i;
    els.push(
      makeElement('post', {
        kind: 'POST',
        layer: 'FENCE',
        profileId: p.postProfileId,
        cutLengthMm: mm(p.frontHeight),
        position_mm: [mm(x), depth, 0],
      }, section),
    );
  }

  // 5) Fasteners — purlin x rafter crossings + rail ends + post base.
  const fasteners = purlinCount * rafterCount + rafterCount * 2 + postCount * 4;
  if (fasteners > 0) {
    els.push(
      makeElement('screw', { kind: 'FASTENER', layer: 'FASTENERS', profileId: p.fastenerProfileId, cutLengthMm: 0, position_mm: [0, 0, 0], qty: fasteners }, section),
    );
  }

  // 6) Warnings — splošne hevristike (nikoli statična presoja).
  if (drop <= 0) {
    warnings.push(`Opozorilo (splošna hevristika): višina na steni ni višja od sprednjega roba — kritina brez padca, voda ne odteka. Preverite padec (priporočeno min. 3 %).`);
  } else if (slopePct < 3) {
    warnings.push(`Opozorilo (splošna hevristika): padec kritine ${slopePct} % < 3 % — preverite odvodnjavanje ali uveljavljen rule_set.`);
  }
  if (p.rafterSpacing > 800) {
    warnings.push(`Opozorilo (splošna hevristika): razmik špirovcev ${p.rafterSpacing} mm > 800 mm — preverite uveljavljen rule_set ali navodila proizvajalca.`);
  }

  return { elements: els, warnings, rafterCount, purlinCount, postCount, slopePct, rafterLengthMm };
}

// ---------------------------------------------------------------------------
// Top-level generate: params + catalog -> elements (BOM built in index.ts)
// ---------------------------------------------------------------------------

export interface GenerateInput {
  params: ConstructionParams;
  catalog: Profile[];
  /** Optional versioned construction rule set (rule_set) applied to warnings. */
  ruleSet?: RuleSet;
}

export interface GenerateOutput {
  elements: Element[];
  warnings: string[];
  /** Derived values referenced by rules (stairs riser height, …). */
  ctx: { riserHeightMm?: number };
}

export function generateElements(input: GenerateInput): GenerateOutput {
  const section = resolveSections(input.catalog);
  let base: { elements: Element[]; warnings: string[] };
  const ctx: { riserHeightMm?: number } = {};
  if (input.params.type === 'DECK') {
    base = generateDeck(input.params, section);
  } else if (input.params.type === 'FENCE') {
    base = generateFence(input.params, section);
  } else if (input.params.type === 'FASADA') {
    base = generateFasada(input.params, section);
  } else if (input.params.type === 'BALKON') {
    base = generateBalkon(input.params, section);
  } else if (input.params.type === 'NADSTRESHEK') {
    base = generateNadstreshek(input.params, section);
  } else {
    const stairs = generateStairs(input.params, section);
    base = stairs;
    ctx.riserHeightMm = stairs.riserHeightMm;
  }
  const ruleWarnings = input.ruleSet ? checkRuleSet(input.params, input.ruleSet, ctx) : [];
  return { elements: base.elements, warnings: [...base.warnings, ...ruleWarnings], ctx };
}
