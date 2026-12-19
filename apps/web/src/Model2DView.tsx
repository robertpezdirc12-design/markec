import { useEffect, useRef, useState } from 'react';
import type { ConstructionParams, GeneratedModel, LayerName } from '@markec/types';
import { buildTopViewRects, buildFenceElevationRects, buildStairsElevationRects, buildFasadaElevationRects, buildBalkonTopViewRects, buildNadstreshekTopViewRects, type Rect2D } from '@markec/cad-kernel';
import { rectsToDXF } from '@markec/dxf-export';

// Colors match the dark theme (canvas cannot read CSS vars portably).
const LAYER_COLORS: Record<LayerName, string> = {
  SUBSTRUCTURE: '#4cc38a',
  SURFACE: 'rgba(242, 163, 60, 0.88)',
  FINISH: '#d9b06a',
  FASTENERS: '#8b93a3',
  FENCE: 'rgba(242, 163, 60, 0.85)',
  NOTES: '#8b93a3',
};

const KIND_COLORS: Record<string, string> = {
  POST: '#c96f4c',
  RAIL: '#d9b06a',
  SLAT: 'rgba(242, 163, 60, 0.85)',
  STEP_TREAD: 'rgba(242, 163, 60, 0.88)',
  STRINGER: '#4cc38a',
  FASADA_BOARD: 'rgba(242, 163, 60, 0.88)',
  BATTEN: '#4cc38a',
};

/** Toggle groups: by layer for plan views (deck, balkon), by kind for elevations. */
function groupsFor(params: ConstructionParams): Array<{ key: string; label: string; color: string }> {
  if (params.type === 'DECK') {
    return (['SUBSTRUCTURE', 'SURFACE', 'FINISH'] as LayerName[]).map((l) => ({
      key: l, label: l, color: LAYER_COLORS[l],
    }));
  }
  if (params.type === 'BALKON') {
    return (['SUBSTRUCTURE', 'SURFACE', 'FENCE'] as LayerName[]).map((l) => ({
      key: l, label: l === 'FENCE' ? 'OGRAJA' : l, color: LAYER_COLORS[l],
    }));
  }
  if (params.type === 'NADSTRESHEK') {
    return (['SUBSTRUCTURE', 'FINISH', 'FENCE'] as LayerName[]).map((l) => ({
      key: l, label: l === 'FENCE' ? 'STEBRI' : l, color: LAYER_COLORS[l],
    }));
  }
  const kinds = params.type === 'FENCE'
    ? ['POST', 'RAIL', 'SLAT']
    : params.type === 'FASADA'
      ? ['BATTEN', 'FASADA_BOARD']
      : ['STEP_TREAD', 'STRINGER'];
  return kinds.map((k) => ({ key: k, label: k, color: KIND_COLORS[k] ?? '#8b93a3' }));
}

/** Generate the DXF document from the model and trigger a file download. */
function downloadDXF(model: GeneratedModel): void {
  const rects = model.params.type === 'DECK'
    ? buildTopViewRects(model.params, model.elements)
    : model.params.type === 'FENCE'
      ? buildFenceElevationRects(model.params, model.elements)
      : model.params.type === 'FASADA'
        ? buildFasadaElevationRects(model.params, model.elements)
        : model.params.type === 'BALKON'
          ? buildBalkonTopViewRects(model.params, model.elements)
          : model.params.type === 'NADSTRESHEK'
            ? buildNadstreshekTopViewRects(model.params, model.elements)
            : buildStairsElevationRects(model.params, model.elements);
  const dxf = rectsToDXF(rects);
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = model.params.type === 'DECK'
    ? `markec-terasa-${model.params.length}x${model.params.width}.dxf`
    : model.params.type === 'FENCE'
      ? `markec-ograja-${model.params.length}x${model.params.height}.dxf`
      : model.params.type === 'FASADA'
        ? `markec-fasada-${model.params.length}x${model.params.height}.dxf`
        : model.params.type === 'BALKON'
          ? `markec-balkon-${model.params.length}x${model.params.width}.dxf`
          : model.params.type === 'NADSTRESHEK'
            ? `markec-nadstreshek-${model.params.length}x${model.params.depth}.dxf`
            : `markec-stopnice-${model.params.totalRise}x${model.params.width}.dxf`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 2D technical view of a generated model:
 * - DECK  -> top view (tloris), toggles by layer.
 * - FENCE -> front elevation (elavacija), ground at bottom, toggles by kind.
 * Geometry comes from cad-kernel projections — the exact same rects feed the
 * DXF export, so the drawing and the exported file can never diverge.
 */
export default function Model2DView({ model }: { model: GeneratedModel }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const groups = groupsFor(model.params);

  // Ensure all groups start visible.
  const ensured = { ...Object.fromEntries(groups.map((g) => [g.key, true])), ...visible };

  const isDeck = model.params.type === 'DECK';
  const isFence = model.params.type === 'FENCE';
  const isStairs = model.params.type === 'STAIRS';
  const isFasada = model.params.type === 'FASADA';
  const isBalkon = model.params.type === 'BALKON';
  const isCanopy = model.params.type === 'NADSTRESHEK';
  const rects: Rect2D[] = isDeck
    ? buildTopViewRects(model.params, model.elements)
    : isBalkon
      ? buildBalkonTopViewRects(model.params, model.elements)
      : isCanopy
        ? buildNadstreshekTopViewRects(model.params, model.elements)
        : isFence
        ? buildFenceElevationRects(model.params, model.elements)
        : isFasada
          ? buildFasadaElevationRects(model.params, model.elements)
          : isStairs
            ? buildStairsElevationRects(model.params, model.elements)
            : [];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || rects.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Bounds over all rects (mm), then scale-to-fit with padding.
    const minX = Math.min(...rects.map((r) => r.x));
    const minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.w));
    const maxY = Math.max(...rects.map((r) => r.y + r.h));
    const pad = 34;
    const scale = Math.min((cssW - 2 * pad) / (maxX - minX), (cssH - 2 * pad) / (maxY - minY));
    const ox = pad - minX * scale + ((cssW - 2 * pad) - (maxX - minX) * scale) / 2;
    const oy = pad - minY * scale + ((cssH - 2 * pad) - (maxY - minY) * scale) / 2;
    const toPx = (v: number) => v * scale;
    // Elevations: y grows upward — flip so the ground sits at bottom.
    const flipped = isFence || isStairs || isFasada;
    const toCanvasY = (r: Rect2D) => (flipped ? maxY - r.y - r.h : r.y);

    // Draw order: behind-members first, surface last (per projection).
    const deckOrder = ['SUBSTRUCTURE', 'FINISH', 'SURFACE'];
    const balkonOrder = ['SUBSTRUCTURE', 'SURFACE', 'FENCE'];
    const canopyOrder = ['SUBSTRUCTURE', 'FENCE', 'FINISH'];
    const fenceOrder = ['SLAT', 'POST', 'RAIL'];
    const stairsOrder = ['STRINGER', 'STEP_TREAD'];
    const fasadaOrder = ['BATTEN', 'FASADA_BOARD'];
    const order = isCanopy ? canopyOrder : isBalkon ? balkonOrder : isFence ? fenceOrder : isStairs ? stairsOrder : isFasada ? fasadaOrder : deckOrder;
    for (const key of order) {
      if (!ensured[key]) continue;
      for (const r of rects) {
        const gKey = isFence || isStairs || isFasada ? r.kind : r.layer;
        if (gKey !== key) continue;
        ctx.fillStyle = isFence || isStairs || isFasada
          ? (KIND_COLORS[r.kind] ?? LAYER_COLORS[r.layer])
          : (LAYER_COLORS[r.layer] ?? '#8b93a3');
        ctx.fillRect(ox + toPx(r.x), oy + toPx(toCanvasY(r)), Math.max(1, toPx(r.w)), Math.max(1, toPx(r.h)));
      }
    }

    // Outline + dimension captions.
    const p = model.params;
    const drawW = maxX - minX;
    const drawH = maxY - minY;
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, toPx(drawW), toPx(drawH));
    ctx.fillStyle = '#8b93a3';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const wLabel = isStairs
      ? `G = ${drawW} mm (razpon)`
      : isFasada
        ? `L = ${p.type === 'FASADA' ? p.length : 0} mm`
        : isFence
          ? `L = ${p.type === 'FENCE' ? p.length : 0} mm`
          : isBalkon
            ? `L = ${p.type === 'BALKON' ? p.length : 0} mm`
            : isCanopy
              ? `L = ${p.type === 'NADSTRESHEK' ? p.length : 0} mm`
              : `L = ${p.type === 'DECK' ? p.length : 0} mm`;
    const hLabel = isStairs
      ? `H = ${p.type === 'STAIRS' ? p.totalRise : 0} mm`
      : isFasada
        ? `H = ${p.type === 'FASADA' ? p.height : 0} mm`
        : isFence
          ? `H = ${p.type === 'FENCE' ? p.height : 0} mm`
          : isBalkon
            ? `Globina = ${p.type === 'BALKON' ? p.width : 0} mm`
            : isCanopy
              ? `Globina = ${p.type === 'NADSTRESHEK' ? p.depth : 0} mm`
              : `Š = ${p.type === 'DECK' ? p.width : 0} mm`;
    ctx.fillText(wLabel, ox + toPx(drawW) / 2, oy - 8);
    ctx.save();
    ctx.translate(ox - 10, oy + toPx(drawH) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(hLabel, 0, 0);
    ctx.restore();
  }, [rects, ensured, isFence, isStairs, isFasada, isBalkon, isCanopy, model.params]);

  if (!isDeck && !isFence && !isStairs && !isFasada && !isBalkon && !isCanopy) return null;

  return (
    <div className="panel view2d">
      <h3>
        {isDeck || isBalkon || isCanopy ? '2D tloris' : '2D elevacija'} <small>iz CAD jedra — plasti, 1 mm natančnost</small>
      </h3>
      <div className="layer-toggles">
        {groups.map((g) => (
          <label key={g.key} className={`layer-chip ${ensured[g.key] ? 'on' : ''}`}>
            <input
              type="checkbox"
              checked={ensured[g.key]}
              onChange={(e) => setVisible((v) => ({ ...v, [g.key]: e.target.checked }))}
            />
            <span className="dot" style={{ background: g.color }} />
            {g.label}
          </label>
        ))}
        <button type="button" className="export-btn" onClick={() => downloadDXF(model)}>
          Izvozi DXF
        </button>
      </div>
      <canvas ref={canvasRef} className="deck-canvas" />
    </div>
  );
}
