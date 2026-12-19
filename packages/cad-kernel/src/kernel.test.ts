import { describe, expect, it } from 'vitest';
import { generate, buildBOM, resolveSections } from '../src/index';
import type { BalkonParams, DeckParams, FasadaParams, FenceParams, NadstreshekParams, Profile, RuleSet, StairsParams } from '@markec/types';

// A small demo catalog shared by tests and the web app.
export const CATALOG: Profile[] = [
  { id: 'board-90x14', code: 'B9014', name: 'WPC deska 90×14', section_mm: [90, 14], material: 'WPC', length_std_mm: 4000, weight_kg_m: 0.9 },
  { id: 'joist-45x21', code: 'J4521', name: 'WPC podkonstrukcija 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.5 },
  { id: 'post-60x60', code: 'P6060', name: 'Ograjni steber 60×60', section_mm: [60, 60], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.6 },
  { id: 'rail-40x25', code: 'R4025', name: 'Ograjni nosilec 40×25', section_mm: [40, 25], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.3 },
  { id: 'slat-21x45', code: 'S2145', name: 'Ograjna letva 21×45', section_mm: [21, 45], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.2 },
  { id: 'screw-wpc', code: 'VWPC', name: 'Vijak za WPC', section_mm: [4, 30], material: 'WPC', length_std_mm: 30, weight_kg_m: 0.001 },
  { id: 'frame-45x21', code: 'F4521', name: 'Robni profil 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.4 },
];

export const DECK: DeckParams = {
  type: 'DECK',
  length: 6000,
  width: 4000,
  boardGap: 2,
  joistSpacing: 400,
  joistSpan: 'WIDTH',
  screwSpacingMm: 500,
  hasFrame: true,
  frameProfileId: 'frame-45x21',
  boardProfileId: 'board-90x14',
  joistProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

export const FENCE: FenceParams = {
  type: 'FENCE',
  length: 6000,
  height: 1000,
  postSpacing: 1000,
  railCount: 2,
  slatSpacing: 80,
  postProfileId: 'post-60x60',
  railProfileId: 'rail-40x25',
  slatProfileId: 'slat-21x45',
  fastenerProfileId: 'screw-wpc',
};

describe('deck generation', () => {
  it('places the right number of boards across the width', () => {
    const { elements } = generate(DECK, { catalog: CATALOG });
    const boards = elements.filter((e) => e.kind === 'DECK_BOARD');
    // width 4000, pitch = 90 + 2 = 92 -> floor(4000/92)+1 = 43+1 = 44
    expect(boards.length).toBe(44);
  });

  it('snap-to-millimetre: board cut length equals model length', () => {
    const { elements } = generate(DECK, { catalog: CATALOG });
    const board = elements.find((e) => e.kind === 'DECK_BOARD')!;
    expect(board.cutLengthMm).toBe(6000);
    expect(board.dims_mm).toEqual([6000, 90, 14]);
  });

  it('joists are spaced along the span with countAlong semantics', () => {
    const { elements } = generate(DECK, { catalog: CATALOG });
    const joists = elements.filter((e) => e.kind === 'JOIST');
    // span along length 6000 at 400 spacing -> floor(6000/400)+1 = 16
    expect(joists.length).toBe(16);
    expect(joists[0].cutLengthMm).toBe(4000); // runs across width
  });

  it('adds perimeter frame elements when hasFrame', () => {
    const { elements } = generate(DECK, { catalog: CATALOG });
    const frames = elements.filter((e) => e.kind === 'FRAME');
    expect(frames.length).toBe(4);
  });

  it('generates a BOM with one line per used profile', () => {
    const { bom } = generate(DECK, { catalog: CATALOG });
    const ids = new Set(bom.lines.map((l) => l.profileId));
    expect(ids.has('board-90x14')).toBe(true);
    expect(ids.has('joist-45x21')).toBe(true);
    // boards contribute the largest length
    const boardLine = bom.lines.find((l) => l.profileId === 'board-90x14')!;
    expect(boardLine.totalMm).toBe(44 * 6000);
  });
});

describe('fence generation', () => {
  it('places posts according to spacing', () => {
    const { elements } = generate(FENCE, { catalog: CATALOG });
    const posts = elements.filter((e) => e.kind === 'POST');
    // length 6000 at 1000 spacing -> 7
    expect(posts.length).toBe(7);
  });

  it('places slats per bay', () => {
    const { elements } = generate(FENCE, { catalog: CATALOG });
    const slats = elements.filter((e) => e.kind === 'SLAT');
    expect(slats.length).toBeGreaterThan(0);
    expect(slats[0].cutLengthMm).toBe(1000); // vertical slat: cut to fence height
  });

  it('warns when fence height is below the 800 mm rule', () => {
    const short: FenceParams = { ...FENCE, height: 700 };
    const { warnings } = generate(short, { catalog: CATALOG });
    expect(warnings.some((w) => w.includes('800'))).toBe(true);
  });
});

describe('unknown profile', () => {
  it('throws when an element references a profile missing from the catalog', () => {
    expect(() => generate({ ...DECK, boardProfileId: 'missing' }, { catalog: CATALOG }))
      .toThrow(/Unknown profile/);
  });
});

// Versioned, sourced, approved construction rule set (rule_set) — SI example.
const SI_RULESET: RuleSet = {
  id: 'SI',
  name: 'Slovenija',
  source: 'Priročnik za projektiranje WPC teras (notranji dokument, prirejen po proizvajalčevih navodilih)',
  version: '1.2',
  validFrom: '2026-01-01',
  approvedBy: 'J. Novak, tehnični direktor',
  rules: [
    { id: 'SI-J1', kind: 'MAX_JOIST_SPACING', limitMm: 400, description: 'Razmik podkonstrukcije največ 400 mm pri deski 90×14.', severity: 'WARNING' },
    { id: 'SI-O1', kind: 'MIN_FENCE_HEIGHT', limitMm: 800, description: 'Najmanjša višina ograje 800 mm.', severity: 'WARNING' },
    { id: 'SI-O2', kind: 'MAX_SLAT_SPACING', limitMm: 100, description: 'Razmik navpičnih letva največ 100 mm (varnost otrok).', severity: 'WARNING' },
    { id: 'SI-D1', kind: 'MAX_BOARD_SPAN', limitMm: 400, description: 'Razpetina deske med nosilci največ 400 mm.', severity: 'WARNING' },
    { id: 'SI-X1', kind: 'CUSTOM', description: 'Obvezno navodilo proizvajalca: zaključni profil ob vsakem robu terase.', severity: 'INFO' },
  ],
  manufacturerNotes: ['Deske polagati z razmikom min. 2 mm zaradi raztezkov.'],
};

describe('rule_set — konstrukcijska pravila (ločeno od waste_rules)', () => {
  it('emits a cited warning when joist spacing exceeds MAX_JOIST_SPACING', () => {
    const violating: DeckParams = { ...DECK, joistSpacing: 500 };
    const { warnings, ruleSet } = generate(violating, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(ruleSet?.id).toBe('SI');
    const hit = warnings.find((w) => w.includes('SI-J1'));
    expect(hit).toBeDefined();
    // The warning must cite source, version, validity and approval.
    expect(hit).toContain('v1.2');
    expect(hit).toContain('velja od 2026-01-01');
    expect(hit).toContain('J. Novak');
    expect(hit).toContain('500 mm presega največ 400 mm');
  });

  it('emits no rule warning when params comply with the set', () => {
    const { warnings } = generate(DECK, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(warnings.some((w) => w.includes('SI-J1'))).toBe(false);
  });

  it('MAX_BOARD_SPAN flags a board span over the limit', () => {
    const violating: DeckParams = { ...DECK, joistSpacing: 600 };
    const { warnings } = generate(violating, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(warnings.some((w) => w.includes('SI-D1') && w.includes('razpetina deske'))).toBe(true);
  });

  it('MIN_FENCE_HEIGHT and MAX_SLAT_SPACING apply to fences', () => {
    const lowFence: FenceParams = { ...FENCE, height: 700, slatSpacing: 120 };
    const { warnings } = generate(lowFence, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(warnings.some((w) => w.includes('SI-O1') && w.includes('700 mm je pod zahtevanimi 800 mm'))).toBe(true);
    expect(warnings.some((w) => w.includes('SI-O2') && w.includes('120 mm presega največ 100 mm'))).toBe(true);
  });

  it('CUSTOM rules require manual verification and are always listed', () => {
    const { warnings } = generate(DECK, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(warnings.some((w) => w.includes('SI-X1') && w.includes('ročno preveritev'))).toBe(true);
  });

  it('marks an unapproved rule set in the citation header', () => {
    const unapproved: RuleSet = { ...SI_RULESET, approvedBy: undefined };
    const { warnings } = generate({ ...DECK, joistSpacing: 500 }, { catalog: CATALOG, ruleSet: unapproved });
    const hit = warnings.find((w) => w.includes('SI-J1'))!;
    expect(hit).toContain('NEPOTRJEN');
  });

  it('every generated model carries the static-assessment disclaimer', () => {
    const { disclaimers } = generate(DECK, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(disclaimers.length).toBe(1);
    expect(disclaimers[0]).toContain('Ne nadomešča statične presoje');
  });

  it('built-in heuristics no longer imply a static assessment', () => {
    const { warnings } = generate({ ...DECK, joistSpacing: 500 }, { catalog: CATALOG });
    expect(warnings.some((w) => /statik/i.test(w))).toBe(false);
    expect(warnings.some((w) => w.includes('hevristika'))).toBe(true);
  });

  it('rule warnings appear even without prices or waste rules', () => {
    const { warnings, bom } = generate({ ...DECK, joistSpacing: 500 }, { catalog: CATALOG, ruleSet: SI_RULESET });
    expect(warnings.some((w) => w.includes('SI-J1'))).toBe(true);
    expect(bom.lines.length).toBeGreaterThan(0);
  });
});

// --- Stopnice ---------------------------------------------------------------

const STAIRS: StairsParams = {
  type: 'STAIRS',
  totalRise: 1050, // 6 × 175 mm
  treadDepth: 280,
  width: 1200,
  stepProfileId: 'board-90x14',
  stringerProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('stairs generation', () => {
  it('derives step count from total rise (target riser 175 mm)', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    const treads = model.elements.filter((e) => e.kind === 'STEP_TREAD');
    expect(treads.length).toBe(6);
    // risers sum to the total rise: 6 × 175 = 1050
    const riser = (model.params as StairsParams).totalRise / 6;
    expect(Math.round(riser * treads.length)).toBe(1050);
  });

  it('treads are cut to the width, stringers follow the slope', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    const tread = model.elements.find((e) => e.kind === 'STEP_TREAD')!;
    expect(tread.cutLengthMm).toBe(1200);
    const stringers = model.elements.filter((e) => e.kind === 'STRINGER');
    expect(stringers.length).toBe(2);
    // run = 6 × 280 = 1680, rise = 1050 -> hypotenuse ≈ √(1680² + 1050²) ≈ 1981
    expect(stringers[0].cutLengthMm).toBe(Math.round(Math.sqrt(1680 ** 2 + 1050 ** 2)));
  });

  it('fasteners scale with steps (4 per tread)', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    const screws = model.elements.find((e) => e.kind === 'FASTENER')!;
    expect(screws.qty).toBe(24);
  });

  it('warns when the riser exceeds 200 mm (heuristics)', () => {
    const steep: StairsParams = { ...STAIRS, totalRise: 1400 }; // 8 × 175
    const { warnings } = generate({ ...steep, treadDepth: 200 }, { catalog: CATALOG });
    // 1400/8 = 175 ok, but treadDepth 200 < 250 triggers the depth warning
    expect(warnings.some((w) => w.includes('globina stopnične površine 200 mm'))).toBe(true);
    const huge: StairsParams = { ...STAIRS, totalRise: 4200 }; // 24 steps × 175 → ok
    // force a high riser: few steps via big rise and rounding to 24 keeps 175…
    // instead: rise 730 -> round(730/175)=4 → riser 182.5 (ok); rise 1950 -> 11 → 177
    // use 710 -> 4 steps → 177.5; 660 -> 4 → 165; to exceed 200 need e.g. 2050/10=205
    const high: StairsParams = { ...STAIRS, totalRise: 2050 }; // round(2050/175)=12 → 170.8
    // force: 1300 -> round(7.43)=7 → 185.7; 1650 -> 9 → 183; 1150 -> 7 → 164…
    // 900 -> 5 → 180; 960 -> 5 → 192; 1010 -> 6 → 168; 300 -> 2 → 150; 210 -> 1 → 210
    const steepSingle: StairsParams = { ...STAIRS, totalRise: 210 }; // 1 step × 210 mm
    const { warnings: w2 } = generate(steepSingle, { catalog: CATALOG });
    expect(w2.some((w) => w.includes('višina stopnje 210 mm'))).toBe(true);
    expect(warnings.length).toBeGreaterThan(0);
    void high;
  });

  it('MAX_RISER_HEIGHT rule fires with citation when riser exceeds the limit', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-S1', kind: 'MAX_RISER_HEIGHT', limitMm: 200, description: 'Višina stopnje največ 200 mm.', severity: 'WARNING' },
      ],
    };
    // 210 mm riser exceeds 200 mm limit
    const { warnings } = generate({ ...STAIRS, totalRise: 210 }, { catalog: CATALOG, ruleSet: rs });
    const hit = warnings.find((w) => w.includes('SI-S1'));
    expect(hit).toBeDefined();
    expect(hit).toContain('višina stopnje 210 mm presega največ 200 mm');
    expect(hit).toContain('v1.2');
  });

  it('MAX_RISER_HEIGHT does not fire when the riser complies', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-S1', kind: 'MAX_RISER_HEIGHT', limitMm: 200, description: 'Višina stopnje največ 200 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate(STAIRS, { catalog: CATALOG, ruleSet: rs }); // 175 mm
    expect(warnings.some((w) => w.includes('SI-S1'))).toBe(false);
  });
});

// --- Fasada -----------------------------------------------------------------

const FASADA: FasadaParams = {
  type: 'FASADA',
  length: 6000,
  height: 3000,
  boardGap: 8,
  orientation: 'VERTICAL',
  battenSpacing: 600,
  boardProfileId: 'board-90x14',
  battenProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('fasada generation', () => {
  it('places vertical boards along the length, cut to the height', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const boards = model.elements.filter((e) => e.kind === 'FASADA_BOARD');
    // pitch = 90 + 8 = 98 -> floor(6000/98)+1 = 61+1 = 62
    expect(boards.length).toBe(62);
    expect(boards[0].cutLengthMm).toBe(3000); // vertical: cut = height
    expect(boards[0].dims_mm).toEqual([3000, 90, 14]);
  });

  it('horizontal orientation swaps board and batten directions', () => {
    const model = generate({ ...FASADA, orientation: 'HORIZONTAL' }, { catalog: CATALOG });
    const boards = model.elements.filter((e) => e.kind === 'FASADA_BOARD');
    // boards stacked along height: floor(3000/98)+1 = 31
    expect(boards.length).toBe(31);
    expect(boards[0].cutLengthMm).toBe(6000); // horizontal: cut = length
    const battens = model.elements.filter((e) => e.kind === 'BATTEN');
    // vertical battens along length: floor(6000/600)+1 = 11
    expect(battens.length).toBe(11);
    expect(battens[0].cutLengthMm).toBe(3000); // vertical batten: cut = height
  });

  it('places battens behind the boards at battenSpacing', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const battens = model.elements.filter((e) => e.kind === 'BATTEN');
    // horizontal battens along height: floor(3000/600)+1 = 6
    expect(battens.length).toBe(6);
    expect(battens[0].cutLengthMm).toBe(6000); // horizontal batten: cut = length
    // first batten at y = 0, second at y = 600
    expect(battens[0].position_mm[1]).toBe(0);
    expect(battens[1].position_mm[1]).toBe(600);
  });

  it('fasteners = one clip per board x batten crossing', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const screws = model.elements.find((e) => e.kind === 'FASTENER')!;
    expect(screws.qty).toBe(62 * 6);
  });

  it('warns when the board gap is below the 2 mm expansion minimum', () => {
    const tight: FasadaParams = { ...FASADA, boardGap: 1 };
    const { warnings } = generate(tight, { catalog: CATALOG });
    expect(warnings.some((w) => w.includes('raztegujejo'))).toBe(true);
  });

  it('MAX_BATTEN_SPACING rule fires with citation when batten spacing exceeds the limit', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-F1', kind: 'MAX_BATTEN_SPACING', limitMm: 500, description: 'Razmik rešetke fasade največ 500 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate({ ...FASADA, battenSpacing: 600 }, { catalog: CATALOG, ruleSet: rs });
    const hit = warnings.find((w) => w.includes('SI-F1'));
    expect(hit).toBeDefined();
    expect(hit).toContain('razmik rešetke fasade 600 mm presega največ 500 mm');
    expect(hit).toContain('v1.2');
  });

  it('MAX_BATTEN_SPACING does not fire when spacing complies', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-F1', kind: 'MAX_BATTEN_SPACING', limitMm: 600, description: 'Razmik rešetke fasade največ 600 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate(FASADA, { catalog: CATALOG, ruleSet: rs }); // exactly 600
    expect(warnings.some((w) => w.includes('SI-F1'))).toBe(false);
  });
});

// --- Balkon -----------------------------------------------------------------

const BALKON: BalkonParams = {
  type: 'BALKON',
  length: 4000,
  width: 1500,
  boardGap: 2,
  joistSpacing: 400,
  railHeight: 1100,
  postSpacing: 1000,
  railCount: 2,
  slatSpacing: 80,
  plateBoardProfileId: 'board-90x14',
  joistProfileId: 'joist-45x21',
  postProfileId: 'post-60x60',
  railProfileId: 'rail-40x25',
  slatProfileId: 'slat-21x45',
  fastenerProfileId: 'screw-wpc',
};

describe('balkon generation', () => {
  it('plate: boards along length, joists across width (deck logic)', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const boards = model.elements.filter((e) => e.kind === 'DECK_BOARD');
    // width 1500, pitch 92 -> floor(1500/92)+1 = 16+1 = 17
    expect(boards.length).toBe(17);
    expect(boards[0].cutLengthMm).toBe(4000);
    const joists = model.elements.filter((e) => e.kind === 'JOIST');
    // length 4000 at 400 spacing -> 11
    expect(joists.length).toBe(11);
    expect(joists[0].cutLengthMm).toBe(1500);
  });

  it('railing: posts on 3 open edges, facade side (y=0) closed', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const posts = model.elements.filter((e) => e.kind === 'POST');
    // front: 5 posts (0..4000 at y=1500); sides: 1 interior post each (y=0 corners)
    expect(posts.length).toBe(5 + 2 * 1);
    // no post at (x>0, y=0) — the facade side is closed
    expect(posts.every((p) => !(p.position_mm[1] === 0 && p.position_mm[0] > 0 && p.position_mm[0] < 4000))).toBe(true);
    // corners at front edge exist
    const ys = posts.filter((p) => p.position_mm[1] === 1500);
    expect(ys.length).toBe(5);
  });

  it('rails: per bay on all 3 edges at railCount heights', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const rails = model.elements.filter((e) => e.kind === 'RAIL');
    // front: 4 bays × 2 = 8; sides: 1 bay × 2 heights × 2 edges = 4
    expect(rails.length).toBe(12);
    // heights are railHeight/(railCount+1) multiples: 1100/3 ≈ 367 and 733
    const ys = [...new Set(rails.map((r) => r.position_mm[2]))].sort((a, b) => a - b);
    expect(ys).toEqual([367, 733]);
  });

  it('slats per bay; fasteners follow the fence pattern', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const slats = model.elements.filter((e) => e.kind === 'SLAT');
    // front: 4 bays × countAlong(1000,80)=13; sides: 2 × countAlong(1500,80)=19
    expect(slats.length).toBe(4 * 13 + 2 * 19);
    expect(slats[0].cutLengthMm).toBe(1100); // slat cut = rail height
    const screws = model.elements.find((e) => e.kind === 'FASTENER')!;
    expect(screws.qty).toBe(slats.length + 12 * 2 + 7 * 4);
  });

  it('MIN_RAILING_HEIGHT rule fires with citation below the limit', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-B1', kind: 'MIN_RAILING_HEIGHT', limitMm: 1100, description: 'Balkonska ograja najmanj 1100 mm (varnost padca).', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate({ ...BALKON, railHeight: 900 }, { catalog: CATALOG, ruleSet: rs });
    const hit = warnings.find((w) => w.includes('SI-B1'));
    expect(hit).toBeDefined();
    expect(hit).toContain('višina balkonske ograje 900 mm je pod zahtevanimi 1100 mm');
    expect(hit).toContain('v1.2');
  });

  it('MIN_RAILING_HEIGHT does not fire when the height complies', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-B1', kind: 'MIN_RAILING_HEIGHT', limitMm: 1100, description: 'Balkonska ograja najmanj 1100 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate(BALKON, { catalog: CATALOG, ruleSet: rs });
    expect(warnings.some((w) => w.includes('SI-B1'))).toBe(false);
  });
});

// --- Nadstrešek -------------------------------------------------------------

const NADSTRESHEK: NadstreshekParams = {
  type: 'NADSTRESHEK',
  length: 5000,
  depth: 3000,
  wallHeight: 2800,
  frontHeight: 2400, // padec 400 mm nad 3000 mm = 13,3 %
  rafterSpacing: 700,
  purlinSpacing: 600,
  postSpacing: 1500,
  rafterProfileId: 'joist-45x21',
  purlinProfileId: 'rail-40x25',
  postProfileId: 'post-60x60',
  wallPlateProfileId: 'frame-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('nadstrešek generation', () => {
  it('wall plate spans the facade, rafters run down the slope', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const plates = model.elements.filter((e) => e.kind === 'FRAME');
    expect(plates.length).toBe(1);
    expect(plates[0].cutLengthMm).toBe(5000);
    const rafters = model.elements.filter((e) => e.kind === 'JOIST');
    // countAlong(5000, 700) = floor(7.14)+1 = 8
    expect(rafters.length).toBe(8);
    // rafter cut = hypotenuse over depth and drop: √(3000² + 400²) ≈ 3027
    expect(rafters[0].cutLengthMm).toBe(Math.round(Math.sqrt(3000 ** 2 + 400 ** 2)));
  });

  it('purlins parallel to the facade with z following the slope', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const purlins = model.elements.filter((e) => e.kind === 'RAIL');
    // countAlong(3000, 600) = 6
    expect(purlins.length).toBe(6);
    expect(purlins[0].cutLengthMm).toBe(5000);
    // heights: wall side 2800 mm, front side 2400 mm
    const zs = purlins.map((p) => p.position_mm[2]).sort((a, b) => a - b);
    expect(zs[0]).toBe(2400);
    expect(zs[zs.length - 1]).toBe(2800);
  });

  it('front posts at the front edge, min 2 for corners', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const posts = model.elements.filter((e) => e.kind === 'POST');
    // max(2, countAlong(5000, 1500) = 4) = 4
    expect(posts.length).toBe(4);
    expect(posts.every((p) => p.position_mm[1] === 3000)).toBe(true); // y = depth
    expect(posts[0].cutLengthMm).toBe(2400);
  });

  it('fasteners = purlin x rafter crossings + rafter ends + post bases', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const screws = model.elements.find((e) => e.kind === 'FASTENER')!;
    expect(screws.qty).toBe(6 * 8 + 8 * 2 + 4 * 4);
  });

  it('warns when the slope is below 3 % or missing entirely', () => {
    const flat: NadstreshekParams = { ...NADSTRESHEK, wallHeight: 2400, frontHeight: 2400 };
    const { warnings } = generate(flat, { catalog: CATALOG });
    expect(warnings.some((w) => w.includes('brez padca'))).toBe(true);
    const shallow: NadstreshekParams = { ...NADSTRESHEK, wallHeight: 2450 };
    const { warnings: w2 } = generate(shallow, { catalog: CATALOG });
    expect(w2.some((w) => w.includes('padec kritine 1.7 %'))).toBe(true);
  });

  it('MAX_RAFTER_SPACING rule fires with citation above the limit', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-N1', kind: 'MAX_RAFTER_SPACING', limitMm: 800, description: 'Razmik špirovcev največ 800 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate({ ...NADSTRESHEK, rafterSpacing: 900 }, { catalog: CATALOG, ruleSet: rs });
    const hit = warnings.find((w) => w.includes('SI-N1'));
    expect(hit).toBeDefined();
    expect(hit).toContain('razmik špirovcev 900 mm presega največ 800 mm');
    expect(hit).toContain('v1.2');
  });

  it('MAX_RAFTER_SPACING does not fire when spacing complies', () => {
    const rs: RuleSet = {
      ...SI_RULESET,
      rules: [
        { id: 'SI-N1', kind: 'MAX_RAFTER_SPACING', limitMm: 800, description: 'Razmik špirovcev največ 800 mm.', severity: 'WARNING' },
      ],
    };
    const { warnings } = generate(NADSTRESHEK, { catalog: CATALOG, ruleSet: rs }); // 700 mm
    expect(warnings.some((w) => w.includes('SI-N1'))).toBe(false);
  });
});
