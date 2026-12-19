import type { BalkonParams, DeckParams, FasadaParams, FenceParams, MaterialPrice, NadstreshekParams, Profile, RuleSet, StairsParams, WasteRule } from '@markec/types';

// ---------------------------------------------------------------------------
// Skupna demo podatkovna baza (rocno vzdrzevana, glej odlocitev C).
// Kasneje ta data pride iz baze po tenantu; struktura je 1:1 s shemo.
// ---------------------------------------------------------------------------

export const CATALOG: Profile[] = [
  { id: 'board-90x14', code: 'B9014', name: 'WPC deska 90×14', section_mm: [90, 14], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.9 },
  { id: 'joist-45x21', code: 'J4521', name: 'WPC podkonstrukcija 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.5 },
  { id: 'post-60x60', code: 'P6060', name: 'Ograjni steber 60×60', section_mm: [60, 60], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.6 },
  { id: 'rail-40x25', code: 'R4025', name: 'Ograjni nosilec 40×25', section_mm: [40, 25], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.3 },
  { id: 'slat-21x45', code: 'S2145', name: 'Ograjna letva 21×45', section_mm: [21, 45], material: 'WPC', length_std_mm: 3000, weight_kg_m: 0.2 },
  { id: 'screw-wpc', code: 'VWPC', name: 'Vijak za WPC', section_mm: [4, 30], material: 'WPC', length_std_mm: 30, weight_kg_m: 0.001 },
  { id: 'frame-45x21', code: 'F4521', name: 'Robni profil 45×21', section_mm: [45, 21], material: 'WPC', length_std_mm: 6000, weight_kg_m: 0.4 },
];

export const PRICES: MaterialPrice[] = [
  { id: 'px-board', profileId: 'board-90x14', provider: 'WPC-Pro', priceValue: 18.5, priceUnit: 'PER_M2', currency: 'EUR', active: true },
  { id: 'px-joist', profileId: 'joist-45x21', provider: 'WPC-Pro', priceValue: 2.1, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-post', profileId: 'post-60x60', provider: 'WPC-Pro', priceValue: 8.5, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-rail', profileId: 'rail-40x25', provider: 'WPC-Pro', priceValue: 1.8, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-slat', profileId: 'slat-21x45', provider: 'WPC-Pro', priceValue: 1.2, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-frame', profileId: 'frame-45x21', provider: 'WPC-Pro', priceValue: 2.4, priceUnit: 'PER_M', currency: 'EUR', active: true },
  { id: 'px-screw', profileId: 'screw-wpc', provider: 'Fixit', priceValue: 0.15, priceUnit: 'PER_PIECE', currency: 'EUR', active: true },
];

export const WASTE: WasteRule[] = [
  { profileId: 'board-90x14', wastePct: 8, cutLossMm: 5 },
  { profileId: 'joist-45x21', wastePct: 5, cutLossMm: 3 },
  { profileId: 'post-60x60', wastePct: 4, cutLossMm: 3 },
  { profileId: 'rail-40x25', wastePct: 5, cutLossMm: 3 },
  { profileId: 'slat-21x45', wastePct: 6, cutLossMm: 3 },
  { profileId: 'frame-45x21', wastePct: 5, cutLossMm: 3 },
];

export const DECK: DeckParams = {
  type: 'DECK',
  length: 6000,
  width: 4000,
  boardGap: 2,
  joistSpacing: 400,
  joistSpan: 'WIDTH',
  screwSpacingMm: 500,
  hasFrame: false,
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

export const STAIRS: StairsParams = {
  type: 'STAIRS',
  totalRise: 1050, // 6 stopnic × 175 mm
  treadDepth: 280,
  width: 1200,
  stepProfileId: 'board-90x14',
  stringerProfileId: 'joist-45x21',
  fastenerProfileId: 'screw-wpc',
};

export const FASADA: FasadaParams = {
  type: 'FASADA',
  length: 6000,
  height: 3000,
  boardGap: 8, // ventilacijski/raztezni razmik
  orientation: 'VERTICAL',
  battenSpacing: 600,
  boardProfileId: 'board-90x14',
  battenProfileId: 'joist-45x21', // rešetka = podkonstrukcijski profil
  fastenerProfileId: 'screw-wpc',
};

export const BALKON: BalkonParams = {
  type: 'BALKON',
  length: 4000,
  width: 1500, // projekcija od fasade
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

// Konstrukcijski rule_set (LOČEN od waste_rules) — demo, ročno vzdrževan.
// Vsak set ima vir, različico, veljavnost in potrditev odgovorne osebe.
export const RULE_SETS: RuleSet[] = [
  {
    id: 'SI',
    name: 'Slovenija',
    source: 'Priročnik za projektiranje WPC teras in ograj (prirejen po navodilih proizvajalca)',
    version: '1.2',
    validFrom: '2026-01-01',
    approvedBy: 'J. Novak, tehnični direktor',
    rules: [
      { id: 'SI-J1', kind: 'MAX_JOIST_SPACING', limitMm: 400, description: 'Razmik podkonstrukcije največ 400 mm pri deski 90×14.', severity: 'WARNING' },
      { id: 'SI-D1', kind: 'MAX_BOARD_SPAN', limitMm: 400, description: 'Razpetina deske med nosilci največ 400 mm.', severity: 'WARNING' },
      { id: 'SI-O1', kind: 'MIN_FENCE_HEIGHT', limitMm: 800, description: 'Najmanjša višina ograje 800 mm (varnost).', severity: 'WARNING' },
      { id: 'SI-O2', kind: 'MAX_SLAT_SPACING', limitMm: 100, description: 'Razmik navpičnih letva največ 100 mm (varnost otrok).', severity: 'WARNING' },
      { id: 'SI-S1', kind: 'MAX_RISER_HEIGHT', limitMm: 200, description: 'Višina stopnje največ 200 mm (udobje in varnost hoje).', severity: 'WARNING' },
      { id: 'SI-F1', kind: 'MAX_BATTEN_SPACING', limitMm: 600, description: 'Razmik rešetke (podkonstrukcije) fasade največ 600 mm.', severity: 'WARNING' },
      { id: 'SI-B1', kind: 'MIN_RAILING_HEIGHT', limitMm: 1100, description: 'Balkonska ograja najmanj 1100 mm (varnost padca).', severity: 'WARNING' },
      { id: 'SI-N1', kind: 'MAX_RAFTER_SPACING', limitMm: 800, description: 'Razmik špirovcev največ 800 mm.', severity: 'WARNING' },
    ],
    manufacturerNotes: ['Deske polagati z razmikom min. 2 mm zaradi raztezkov.'],
  },
  {
    id: 'CUSTOM',
    name: 'Lastna pravila (primer nepotrjenega seta)',
    source: 'Notranji pravilnik demo d.o.o.',
    version: '0.3',
    validFrom: '2026-12-01',
    rules: [
      { id: 'CU-J1', kind: 'MAX_JOIST_SPACING', limitMm: 350, description: 'Notranji standard: razmik nosilcev največ 350 mm.', severity: 'WARNING' },
      { id: 'CU-O1', kind: 'MIN_FENCE_HEIGHT', limitMm: 900, description: 'Notranji standard: ograja min. 900 mm.', severity: 'WARNING' },
    ],
  },
];

export const eur = (n: number) =>
  n.toLocaleString('sl-SI', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });

export const NADSTRESHEK: NadstreshekParams = {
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
