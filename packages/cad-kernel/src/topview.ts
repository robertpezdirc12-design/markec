// @markec/cad-kernel — top-view (tloris) geometry shared by the 2D canvas view
// and the DXF exporter. Single source of truth: whatever is drawn is exported.

import type { BalkonParams, ConstructionParams, DeckParams, Element, FasadaParams, LayerName, NadstreshekParams, StairsParams } from '@markec/types';

/** An axis-aligned rectangle in model space (mm), ready to draw or export. */
export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
  layer: LayerName;
  kind: string;
}

/**
 * Project linear deck members to 2D top view rects (mm).
 * x runs along `length`, y runs along `width`.
 *
 * Classification:
 * - DECK_BOARD: runs along length at y = position.
 * - JOIST: joistSpan WIDTH -> vertical member at x = position (cut = width);
 *         joistSpan LENGTH -> horizontal member at y = position (cut = length).
 * - FRAME: sits outside the width band (y < 0 or y >= width) -> horizontal
 *         edge; otherwise outside the length band -> vertical edge. This uses
 *         element position only, so it is correct for any frame width.
 *
 * FASTENER and other piece-counted elements have no footprint — skipped.
 */
export function buildTopViewRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'DECK') return [];
  const deck = params as DeckParams;
  const out: Rect2D[] = [];
  for (const el of elements) {
    const cutLen = el.dims_mm[0];
    const w = el.dims_mm[1];
    const [px, py] = el.position_mm;
    if (el.kind === 'DECK_BOARD') {
      out.push({ x: px, y: py, w: cutLen, h: w, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'JOIST') {
      if (deck.joistSpan === 'WIDTH') {
        out.push({ x: px, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind });
      } else {
        out.push({ x: px, y: py, w: cutLen, h: w, layer: el.layer, kind: el.kind });
      }
    } else if (el.kind === 'FRAME') {
      const horizontal = py < 0 || py >= deck.width;
      out.push(
        horizontal
          ? { x: px, y: py, w: cutLen, h: w, layer: el.layer, kind: el.kind }
          : { x: px, y: py, w, h: cutLen, layer: el.layer, kind: el.kind },
      );
    }
  }
  return out;
}

/**
 * Project fence members to 2D front elevation (elavacija) rects (mm).
 * x runs along `length`, y runs along `height` above ground (0 = ground line).
 * NOTE: y grows upward — the view flips it for drawing.
 *
 * Classification (all elements are on the FENCE layer):
 * - POST: vertical, cut = height, centered on x = position.
 * - RAIL: horizontal, cut = bay segment, at height y = position_y; vertical
 *         extent = profile height (dims[2]).
 * - SLAT: vertical, cut = height, starting at x = position.
 *
 * FASTENER is piece-counted — no footprint, skipped.
 */
export function buildFenceElevationRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'FENCE') return [];
  const out: Rect2D[] = [];
  for (const el of elements) {
    const cutLen = el.dims_mm[0];
    const w = el.dims_mm[1];
    const hProfile = el.dims_mm[2];
    const [px, py] = el.position_mm;
    if (el.kind === 'POST') {
      out.push({ x: px - w / 2, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'RAIL') {
      out.push({ x: px, y: py, w: cutLen, h: hProfile, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'SLAT') {
      out.push({ x: px, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind });
    }
  }
  return out;
}

/**
 * Project stairs to a side elevation (prek) rects (mm).
 * x runs along the going (treadDepth direction), y runs along height above
 * the lower floor (y grows upward — the view flips it).
 * Treads become step rects; stringers are diagonal members — omitted here
 * (drawn separately by the 3D view later).
 */
export function buildStairsElevationRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'STAIRS') return [];
  const stairs = params as StairsParams;
  const out: Rect2D[] = [];
  for (const el of elements) {
    if (el.kind !== 'STEP_TREAD') continue;
    const [px, , pz] = el.position_mm;
    // tread: horizontal extent = treadDepth, vertical extent = profile height
    const hProfile = el.dims_mm[2] || el.dims_mm[1];
    out.push({ x: px, y: pz, w: Math.min(stairs.treadDepth, el.dims_mm[0]), h: hProfile, layer: el.layer, kind: el.kind });
  }
  return out;
}

/**
 * Project facade cladding to a front elevation (elavacija) rects (mm).
 * x runs along `length`, y runs along `height` above ground (y grows upward —
 * the view flips it). Battens sit BEHIND the boards (drawn first).
 *
 * Classification:
 * - VERTICAL orientation: FASADA_BOARD vertical (cut = height) at x = position;
 *   BATTEN horizontal (cut = length) at y = position.
 * - HORIZONTAL orientation: FASADA_BOARD horizontal (cut = length) at
 *   y = position; BATTEN vertical (cut = height) at x = position.
 *
 * FASTENER is piece-counted — no footprint, skipped.
 */
export function buildFasadaElevationRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'FASADA') return [];
  const fasada = params as FasadaParams;
  const vertical = fasada.orientation === 'VERTICAL';
  const out: Rect2D[] = [];
  for (const el of elements) {
    const cutLen = el.dims_mm[0];
    const w = el.dims_mm[1];
    const hProfile = el.dims_mm[2];
    const [px, py] = el.position_mm;
    if (el.kind === 'FASADA_BOARD') {
      out.push(
        vertical
          ? { x: px, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind }
          : { x: 0, y: py, w: cutLen, h: hProfile, layer: el.layer, kind: el.kind },
      );
    } else if (el.kind === 'BATTEN') {
      out.push(
        vertical
          ? { x: px, y: py, w: cutLen, h: hProfile, layer: el.layer, kind: el.kind }
          : { x: px, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind },
      );
    }
  }
  return out;
}

/**
 * Project balcony to a top view (tloris) rects (mm).
 * x runs along `length` (facade direction), y along `width` (projection depth,
 * facade side y=0). Boards run along length; joists across width; railing
 * members appear as cross-section footprints:
 * - POST: small square centered on (px, py).
 * - RAIL: front rails (py >= width) horizontal along x; side rails vertical
 *   along y (x near 0 or length).
 * - SLAT: small footprint square at its position.
 * FASTENER is piece-counted — skipped.
 */
export function buildBalkonTopViewRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'BALKON') return [];
  const balkon = params as BalkonParams;
  const out: Rect2D[] = [];
  for (const el of elements) {
    const cutLen = el.dims_mm[0];
    const w = el.dims_mm[1];
    const hSec = el.dims_mm[2];
    const [px, py] = el.position_mm;
    if (el.kind === 'DECK_BOARD') {
      out.push({ x: px, y: py, w: cutLen, h: w, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'JOIST') {
      out.push({ x: px, y: 0, w, h: cutLen, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'POST') {
      out.push({ x: px - w / 2, y: py - hSec / 2, w, h: hSec, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'RAIL') {
      // Front rails sit at y = width and run along x; side rails at x = 0/length run along y.
      const isFront = py >= balkon.width;
      out.push(
        isFront
          ? { x: px, y: py - w / 2, w: cutLen, h: w, layer: el.layer, kind: el.kind }
          : { x: px - w / 2, y: py, w, h: cutLen, layer: el.layer, kind: el.kind },
      );
    } else if (el.kind === 'SLAT') {
      out.push({ x: px - w / 2, y: py - hSec / 2, w, h: hSec, layer: el.layer, kind: el.kind });
    }
  }
  return out;
}

/**
 * Project canopy to a top view (tloris) rects (mm).
 * x runs along `length` (facade), y along `depth` (projection from wall,
 * wall side y=0). Rafters run along depth; purlins along length; the wall
 * plate sits at y=0; posts are squares at the front edge (y = depth).
 * Diagonal slope is lost in plan view — rafter footprint spans the depth.
 * FASTENER is piece-counted — skipped.
 */
export function buildNadstreshekTopViewRects(params: ConstructionParams, elements: Element[]): Rect2D[] {
  if (params.type !== 'NADSTRESHEK') return [];
  const canopy = params as NadstreshekParams;
  const out: Rect2D[] = [];
  for (const el of elements) {
    const cutLen = el.dims_mm[0];
    const w = el.dims_mm[1];
    const hSec = el.dims_mm[2];
    const [px, py] = el.position_mm;
    if (el.kind === 'JOIST') {
      // rafter: footprint spans the full depth (horizontal projection of the slope)
      out.push({ x: px, y: 0, w, h: canopy.depth, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'RAIL') {
      // purlin: parallel to facade
      out.push({ x: 0, y: py, w: cutLen, h: w, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'FRAME') {
      // wall plate at y = 0
      out.push({ x: px, y: 0, w: cutLen, h: w, layer: el.layer, kind: el.kind });
    } else if (el.kind === 'POST') {
      out.push({ x: px - w / 2, y: py - hSec / 2, w, h: hSec, layer: el.layer, kind: el.kind });
    }
  }
  return out;
}
