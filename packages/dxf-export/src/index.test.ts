import { describe, expect, it } from 'vitest';
import { rectsToDXF } from '../src/index';
import { generate, buildTopViewRects, buildFenceElevationRects, buildStairsElevationRects, buildFasadaElevationRects, buildBalkonTopViewRects, buildNadstreshekTopViewRects } from '@markec/cad-kernel';
import type { BalkonParams, NadstreshekParams, Profile, DeckParams, FasadaParams, FenceParams, StairsParams } from '@markec/types';

const CATALOG: Profile[] = [
  { id: 'board-90x14', code: 'B9014', name: 'WPC deska 90×14', section_mm: [90, 14], material: 'WPC', length_std_mm: 4000, weight_kg_m: 0.9 },
  { id: 'joist-45x21', code: 'J4521', name: 'WPC podkonstrukcija 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.5 },
  { id: 'post-60x60', code: 'P6060', name: 'Ograjni steber 60×60', section_mm: [60, 60], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.6 },
  { id: 'rail-40x25', code: 'R4025', name: 'Ograjni nosilec 40×25', section_mm: [40, 25], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.3 },
  { id: 'slat-21x45', code: 'S2145', name: 'Ograjna letva 21×45', section_mm: [21, 45], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.2 },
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
  hasFrame: true,
  frameProfileId: 'frame-45x21',
  boardProfileId: 'board-90x14',
  joistProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('rectsToDXF — structure', () => {
  it('emits a valid minimal DXF R12 skeleton', () => {
    const dxf = rectsToDXF([
      { x: 0, y: 0, w: 1000, h: 90, layer: 'SURFACE' },
    ]);
    expect(dxf.startsWith('0\nSECTION\n2\nHEADER\n')).toBe(true);
    expect(dxf).toContain('AC1009');
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    const sections = dxf.match(/0\nSECTION/g) ?? [];
    const endsecs = dxf.match(/0\nENDSEC/g) ?? [];
    expect(sections.length).toBe(3); // HEADER, TABLES, ENTITIES
    expect(endsecs.length).toBe(3);
  });

  it('declares each used layer with its ACI color', () => {
    const dxf = rectsToDXF([
      { x: 0, y: 0, w: 1000, h: 90, layer: 'SURFACE' },
      { x: 0, y: 0, w: 45, h: 1000, layer: 'SUBSTRUCTURE' },
    ]);
    expect(dxf).toContain('2\nSURFACE');
    expect(dxf).toContain('2\nSUBSTRUCTURE');
    // LAYER table count = 2
    expect(dxf).toContain('TABLE\n2\nLAYER\n70\n2');
    expect(dxf).toContain('62\n30'); // SURFACE -> ACI 30
    expect(dxf).toContain('62\n3');  // SUBSTRUCTURE -> ACI 3
  });

  it('emits 4 LINE entities per rectangle with correct coordinates', () => {
    const dxf = rectsToDXF([
      { x: 100, y: 200, w: 6000, h: 90, layer: 'SURFACE' },
    ]);
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(4);
    // first edge: (100,200) -> (6100,200)
    expect(dxf).toContain('10\n100.00');
    expect(dxf).toContain('20\n200.00');
    expect(dxf).toContain('11\n6100.00');
    // last edge closes back at start
    expect(dxf).toContain('11\n100.00');
    expect(dxf).toContain('21\n290.00'); // y0 + h
  });

  it('handles an empty rect list gracefully', () => {
    const dxf = rectsToDXF([]);
    expect(dxf).toContain('TABLE\n2\nLAYER\n70\n0');
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
  });
});

describe('deck model -> DXF (end-to-end)', () => {
  it('exports every linear member of the demo deck on its layer', () => {
    const model = generate(DECK, { catalog: CATALOG });
    const rects = buildTopViewRects(model.params, model.elements);
    // 44 boards + 16 joists + 4 frames = 64 linear members
    expect(rects.length).toBe(64);
    const dxf = rectsToDXF(rects);
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(64 * 4);
    expect(dxf).toContain('2\nSURFACE');
    expect(dxf).toContain('2\nSUBSTRUCTURE');
    expect(dxf).toContain('2\nFINISH');
    // fasteners are piece-counted — no footprint, not exported
    expect(dxf).not.toContain('2\nFASTENERS');
  });

  it('first board outline sits at y=0 spanning the full length', () => {
    const model = generate(DECK, { catalog: CATALOG });
    const rects = buildTopViewRects(model.params, model.elements);
    const firstBoard = rects.find((r) => r.kind === 'DECK_BOARD')!;
    expect(firstBoard.x).toBe(0);
    expect(firstBoard.y).toBe(0);
    expect(firstBoard.w).toBe(6000);
    expect(firstBoard.h).toBe(90);
  });

  it('frame classification uses position (N/S horizontal, W/E vertical)', () => {
    const model = generate(DECK, { catalog: CATALOG });
    const rects = buildTopViewRects(model.params, model.elements);
    const frames = rects.filter((r) => r.kind === 'FRAME');
    expect(frames.length).toBe(4);
    const horizontal = frames.filter((f) => f.w > f.h);
    const vertical = frames.filter((f) => f.h > f.w);
    expect(horizontal.length).toBe(2); // N + S
    expect(vertical.length).toBe(2);   // W + E
    // N frame sits above the width band
    const north = horizontal.find((f) => f.y < 0)!;
    expect(north.y).toBe(-45);
    expect(north.w).toBe(6090); // length + 2*45
  });
});

const FENCE: FenceParams = {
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

describe('fence model -> elevation -> DXF (end-to-end)', () => {
  it('projects posts, rails and slats into the elevation plane', () => {
    const model = generate(FENCE, { catalog: CATALOG });
    const rects = buildFenceElevationRects(model.params, model.elements);
    // 7 posts + 12 rails (6 bays x 2) + slats (6 bays x countAlong(1000,80)=13 -> 78)
    const posts = rects.filter((r) => r.kind === 'POST');
    const rails = rects.filter((r) => r.kind === 'RAIL');
    const slats = rects.filter((r) => r.kind === 'SLAT');
    expect(posts.length).toBe(7);
    expect(rails.length).toBe(12);
    expect(slats.length).toBe(78);
    expect(rects.length).toBe(7 + 12 + 78);
    // fasteners excluded
    expect(rects.some((r) => r.kind === 'FASTENER')).toBe(false);
  });

  it('posts are centered, slats run full height, rails sit at their height', () => {
    const model = generate(FENCE, { catalog: CATALOG });
    const rects = buildFenceElevationRects(model.params, model.elements);
    const post = rects.find((r) => r.kind === 'POST')!;
    expect(post.h).toBe(1000);   // full height
    expect(post.w).toBe(60);     // post section
    expect(post.x).toBe(-30);    // first post centered on x=0
    const slat = rects.find((r) => r.kind === 'SLAT')!;
    expect(slat.h).toBe(1000);
    expect(slat.w).toBe(21);     // slat section width
    const rail = rects.find((r) => r.kind === 'RAIL')!;
    expect(rail.h).toBe(25);     // rail profile height (dims[2])
    expect(rail.y).toBeGreaterThan(0); // above ground
    expect(rail.w).toBe(1000);   // bay segment between post centers minus half edges
  });

  it('fence DXF lands on the FENCE layer and is a valid document', () => {
    const model = generate(FENCE, { catalog: CATALOG });
    const rects = buildFenceElevationRects(model.params, model.elements);
    const dxf = rectsToDXF(rects);
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    expect(dxf).toContain('2\nFENCE');
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(rects.length * 4);
  });

  it('deck projection returns empty for fence params (and vice versa)', () => {
    const fenceModel = generate(FENCE, { catalog: CATALOG });
    expect(buildTopViewRects(fenceModel.params, fenceModel.elements)).toEqual([]);
    const deckModel = generate(DECK, { catalog: CATALOG });
    expect(buildFenceElevationRects(deckModel.params, deckModel.elements)).toEqual([]);
  });
});

const STAIRS: StairsParams = {
  type: 'STAIRS',
  totalRise: 1050, // 6 steps × 175 mm
  treadDepth: 280,
  width: 1200,
  stepProfileId: 'board-90x14',
  stringerProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('stairs model -> elevation -> DXF (end-to-end)', () => {
  it('projects one tread rect per step into the elevation plane', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    const rects = buildStairsElevationRects(model.params, model.elements);
    // 1050 / 175 = 6 steps
    expect(rects.length).toBe(6);
    expect(rects.every((r) => r.kind === 'STEP_TREAD')).toBe(true);
    // stringers are diagonal — not in the elevation projection
    expect(rects.some((r) => r.kind === 'STRINGER')).toBe(false);
    // first tread on the ground, last one one riser below the total rise
    expect(rects[0].y).toBe(0);
    expect(rects[rects.length - 1].y).toBe(875); // 5 × 175
    // horizontal stepping: each next tread one treadDepth further
    expect(rects[1].x).toBe(280);
  });

  it('stairs DXF is a valid document on the SURFACE layer', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    const rects = buildStairsElevationRects(model.params, model.elements);
    const dxf = rectsToDXF(rects);
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    expect(dxf).toContain('2\nSURFACE');
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(rects.length * 4);
  });

  it('deck and fence projections return empty for stairs', () => {
    const model = generate(STAIRS, { catalog: CATALOG });
    expect(buildTopViewRects(model.params, model.elements)).toEqual([]);
    expect(buildFenceElevationRects(model.params, model.elements)).toEqual([]);
  });
});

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

describe('fasada model -> elevation -> DXF (end-to-end)', () => {
  it('projects vertical boards and horizontal battens into the elevation plane', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const rects = buildFasadaElevationRects(model.params, model.elements);
    // 62 boards + 6 battens; fasteners excluded
    const boards = rects.filter((r) => r.kind === 'FASADA_BOARD');
    const battens = rects.filter((r) => r.kind === 'BATTEN');
    expect(boards.length).toBe(62);
    expect(battens.length).toBe(6);
    expect(rects.length).toBe(68);
    expect(rects.some((r) => r.kind === 'FASTENER')).toBe(false);
  });

  it('vertical boards run full height, battens span the full length behind', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const rects = buildFasadaElevationRects(model.params, model.elements);
    const board = rects.find((r) => r.kind === 'FASADA_BOARD')!;
    expect(board.h).toBe(3000);  // full facade height
    expect(board.w).toBe(90);    // board section width
    expect(board.y).toBe(0);     // starts at ground
    const batten = rects.find((r) => r.kind === 'BATTEN')!;
    expect(batten.w).toBe(6000); // full length
    expect(batten.h).toBe(21);   // batten profile height (dims[2])
    expect(batten.y).toBe(0);    // first batten at ground level
  });

  it('horizontal orientation swaps the projection axes', () => {
    const model = generate({ ...FASADA, orientation: 'HORIZONTAL' }, { catalog: CATALOG });
    const rects = buildFasadaElevationRects(model.params, model.elements);
    const board = rects.find((r) => r.kind === 'FASADA_BOARD')!;
    expect(board.w).toBe(6000);  // horizontal board: full length
    expect(board.h).toBe(14);    // board profile height
    const batten = rects.find((r) => r.kind === 'BATTEN')!;
    expect(batten.h).toBe(3000); // vertical batten: full height
    expect(batten.w).toBe(45);   // batten section width
  });

  it('fasada DXF is a valid document on SURFACE + SUBSTRUCTURE layers', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    const rects = buildFasadaElevationRects(model.params, model.elements);
    const dxf = rectsToDXF(rects);
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    expect(dxf).toContain('2\nSURFACE');
    expect(dxf).toContain('2\nSUBSTRUCTURE');
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(rects.length * 4);
  });

  it('other projections return empty for fasada params', () => {
    const model = generate(FASADA, { catalog: CATALOG });
    expect(buildTopViewRects(model.params, model.elements)).toEqual([]);
    expect(buildFenceElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildStairsElevationRects(model.params, model.elements)).toEqual([]);
  });
});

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

describe('balkon model -> top view -> DXF (end-to-end)', () => {
  it('projects the plate plus every railing member footprint', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const rects = buildBalkonTopViewRects(model.params, model.elements);
    // 17 boards + 11 joists + 7 posts + 12 rails + 90 slats = 137
    const boards = rects.filter((r) => r.kind === 'DECK_BOARD');
    const joists = rects.filter((r) => r.kind === 'JOIST');
    const posts = rects.filter((r) => r.kind === 'POST');
    const rails = rects.filter((r) => r.kind === 'RAIL');
    const slats = rects.filter((r) => r.kind === 'SLAT');
    expect(boards.length).toBe(17);
    expect(joists.length).toBe(11);
    expect(posts.length).toBe(7);
    expect(rails.length).toBe(12);
    expect(slats.length).toBe(90);
    expect(rects.length).toBe(17 + 11 + 7 + 12 + 90);
    expect(rects.some((r) => r.kind === 'FASTENER')).toBe(false);
  });

  it('front rails run along x, side rails along y, posts are squares', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const rects = buildBalkonTopViewRects(model.params, model.elements);
    const post = rects.find((r) => r.kind === 'POST')!;
    expect(post.w).toBe(60);   // post section square
    expect(post.h).toBe(60);
    const frontRail = rects.filter((r) => r.kind === 'RAIL').find((r) => r.y >= BALKON.width - 30)!;
    expect(frontRail.w).toBe(1000); // front rail runs along x (bay length)
    const sideRail = rects.filter((r) => r.kind === 'RAIL').find((r) => r.y < BALKON.width - 30)!;
    expect(sideRail.h).toBe(1500);  // side rail runs along y (full side bay)
    const slat = rects.find((r) => r.kind === 'SLAT')!;
    expect(slat.w).toBe(21);   // slat cross-section footprint
    expect(slat.h).toBe(45);
  });

  it('balkon DXF is a valid document on SURFACE + SUBSTRUCTURE + FENCE layers', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    const rects = buildBalkonTopViewRects(model.params, model.elements);
    const dxf = rectsToDXF(rects);
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    expect(dxf).toContain('2\nSURFACE');
    expect(dxf).toContain('2\nSUBSTRUCTURE');
    expect(dxf).toContain('2\nFENCE');
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(rects.length * 4);
  });

  it('other projections return empty for balkon params', () => {
    const model = generate(BALKON, { catalog: CATALOG });
    expect(buildTopViewRects(model.params, model.elements)).toEqual([]);
    expect(buildFenceElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildStairsElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildFasadaElevationRects(model.params, model.elements)).toEqual([]);
  });
});

const NADSTRESHEK: NadstreshekParams = {
  type: 'NADSTRESHEK',
  length: 5000,
  depth: 3000,
  wallHeight: 2800,
  frontHeight: 2400,
  rafterSpacing: 700,
  purlinSpacing: 600,
  postSpacing: 1500,
  rafterProfileId: 'joist-45x21',
  purlinProfileId: 'rail-40x25',
  postProfileId: 'post-60x60',
  wallPlateProfileId: 'frame-45x21',
  fastenerProfileId: 'screw-wpc',
};

describe('nadstrešek model -> top view -> DXF (end-to-end)', () => {
  it('projects the plate structure: rafters, purlins, wall plate, posts', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const rects = buildNadstreshekTopViewRects(model.params, model.elements);
    // 8 rafters + 6 purlins + 1 wall plate + 4 posts = 19
    const rafters = rects.filter((r) => r.kind === 'JOIST');
    const purlins = rects.filter((r) => r.kind === 'RAIL');
    const plates = rects.filter((r) => r.kind === 'FRAME');
    const posts = rects.filter((r) => r.kind === 'POST');
    expect(rafters.length).toBe(8);
    expect(purlins.length).toBe(6);
    expect(plates.length).toBe(1);
    expect(posts.length).toBe(4);
    expect(rects.length).toBe(19);
    expect(rects.some((r) => r.kind === 'FASTENER')).toBe(false);
  });

  it('rafters span the full depth, purlins span the full length, posts at the front edge', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const rects = buildNadstreshekTopViewRects(model.params, model.elements);
    const rafter = rects.find((r) => r.kind === 'JOIST')!;
    expect(rafter.h).toBe(3000); // rafter footprint = full depth
    expect(rafter.w).toBe(45);   // rafter section width
    const purlin = rects.find((r) => r.kind === 'RAIL')!;
    expect(purlin.w).toBe(5000); // purlin runs the full length
    const plate = rects.find((r) => r.kind === 'FRAME')!;
    expect(plate.y).toBe(0);     // wall plate at the wall side
    expect(plate.w).toBe(5000);
    const post = rects.find((r) => r.kind === 'POST')!;
    expect(post.w).toBe(60);     // post square
    expect(post.y).toBeGreaterThanOrEqual(3000 - 30); // at the front edge
  });

  it('nadstrešek DXF is a valid document on SUBSTRUCTURE + FENCE + FINISH layers', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    const rects = buildNadstreshekTopViewRects(model.params, model.elements);
    const dxf = rectsToDXF(rects);
    expect(dxf.endsWith('0\nEOF\n')).toBe(true);
    expect(dxf).toContain('2\nSUBSTRUCTURE');
    expect(dxf).toContain('2\nFENCE');
    expect(dxf).toContain('2\nFINISH');
    const lines = dxf.match(/0\nLINE/g) ?? [];
    expect(lines.length).toBe(rects.length * 4);
  });

  it('other projections return empty for nadstrešek params', () => {
    const model = generate(NADSTRESHEK, { catalog: CATALOG });
    expect(buildTopViewRects(model.params, model.elements)).toEqual([]);
    expect(buildFenceElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildStairsElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildFasadaElevationRects(model.params, model.elements)).toEqual([]);
    expect(buildBalkonTopViewRects(model.params, model.elements)).toEqual([]);
  });
});
