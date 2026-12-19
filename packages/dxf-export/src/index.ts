// @markec/dxf-export — minimal DXF R12 (AC1009) writer, layer-based.
// Autonomous package: takes plain rectangles (structural typing, no imports
// from other @markec packages) and emits valid DXF text. Units = millimetres.
//
// Scope (BACKLOG A11): 2D top-view geometry on layers, LINE entities only —
// sufficient for CAD viewers / LibreCAD / AutoCAD import. Arcs/text come later.

/** A rectangle in model space (mm). `layer` matches the domain LayerName. */
export interface DxfRect {
  x: number;
  y: number;
  w: number;
  h: number;
  layer: string;
}

/** AutoCAD Color Index per domain layer (fallback 7 = white/black). */
const ACI: Record<string, number> = {
  SUBSTRUCTURE: 3, // green
  SURFACE: 30,     // orange
  FINISH: 40,
  FASTENERS: 8,
  FENCE: 3,
  NOTES: 8,
};

/** Append one group code / value pair. */
function g(code: number | string, value: string | number): string {
  return `${code}\n${value}\n`;
}

/**
 * Serialize top-view rectangles into a DXF R12 document.
 * Each rectangle becomes a closed outline of 4 LINE entities on its layer.
 */
export function rectsToDXF(rects: DxfRect[]): string {
  const layers = [...new Set(rects.map((r) => r.layer))].sort();

  let d = '';
  // HEADER
  d += g(0, 'SECTION') + g(2, 'HEADER');
  d += g(9, '$ACADVER') + g(1, 'AC1009');
  d += g(9, '$INSUNITS') + g(70, 4); // 4 = millimetres (informative in R12)
  d += g(0, 'ENDSEC');

  // TABLES — LAYER table, one entry per used layer
  d += g(0, 'SECTION') + g(2, 'TABLES');
  d += g(0, 'TABLE') + g(2, 'LAYER') + g(70, layers.length);
  for (const layer of layers) {
    d += g(0, 'LAYER');
    d += g(2, layer);
    d += g(70, 0);              // flags: visible, unfrozen
    d += g(62, ACI[layer] ?? 7); // ACI color
    d += g(6, 'CONTINUOUS');     // linetype
  }
  d += g(0, 'ENDTAB') + g(0, 'ENDSEC');

  // ENTITIES — 4 LINE edges per rectangle
  d += g(0, 'SECTION') + g(2, 'ENTITIES');
  for (const r of rects) {
    const x0 = r.x, y0 = r.y;
    const x1 = r.x + r.w, y1 = r.y + r.h;
    const edges: Array<[number, number, number, number]> = [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      d += g(0, 'LINE') + g(8, r.layer);
      d += g(10, ax.toFixed(2)) + g(20, ay.toFixed(2)) + g(30, '0.0');
      d += g(11, bx.toFixed(2)) + g(21, by.toFixed(2)) + g(31, '0.0');
    }
  }
  d += g(0, 'ENDSEC');
  d += g(0, 'EOF');
  return d;
}
