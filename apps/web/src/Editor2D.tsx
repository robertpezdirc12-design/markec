// A5: interaktivni 2D urejevalnik z mm poključanjem — plasti, robovi za vlečenje,
// klik-inspektor elementov. Podpora za tlorise (flipY off) in elevacije (flipY on,
// tla spodaj), skupine po plasti ali vrsti elementa, neurejljive mere.
// Geometria prihaja iz cad-kernel projekcij (isti vir resnice kot DXF izvoz),
// urejanje pa spreminja parametrične mere — jedro ostane vir resnice, ne risba.

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import type { Rect2D } from '@markec/cad-kernel';

export interface EditorGroup {
  key: string;
  label: string;
  color: string;
}

const HANDLE = 9; // radij zadetka robova (px)
const PAD = 40;   // rob okoli risbe (px)

function snapClamp(v: number, snap: number, min: number, max: number): number {
  const s = Math.round(v / snap) * snap;
  return Math.min(max, Math.max(min, s));
}

export default function Editor2D(props: {
  rects: Rect2D[];
  dimX: number;
  dimY: number;
  labelX: string;
  labelY: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  groups: EditorGroup[];
  /** Ali je X mere uredljiv (privzeto da). */
  editableX?: boolean;
  /** Ali je Y mere uredljiv (privzeto da). */
  editableY?: boolean;
  /** Elevacija: y meri od tal navzgor — izris se zrcali (tla spodaj). */
  flipY?: boolean;
  /** Ključ skupine: 'layer' za tlorise, 'kind' za elevacije. */
  groupBy?: 'layer' | 'kind';
  onDimChange: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const geoRef = useRef({ scale: 1, ox: 0, oy: 0, maxYmm: 1 });
  const dragGeoRef = useRef({ scale: 1, ox: 0, oy: 0, maxYmm: 1 });
  const liveRef = useRef<{ x: number; y: number } | null>(null);
  const lastDownHitRef = useRef<'' | 'x' | 'y'>('');
  const [snap, setSnap] = useState(10);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [dragging, setDragging] = useState<'' | 'x' | 'y'>('');
  const [live, setLive] = useState<{ x: number; y: number } | null>(null);
  const [info, setInfo] = useState<{ kind: string; layer: string; x: number; y: number; w: number; h: number } | null>(null);
  const [hover, setHover] = useState<'' | 'x' | 'y'>('');
  const historyRef = useRef<Array<{ x: number; y: number }>>([]);
  const histIndexRef = useRef(-1);

  const ensured = { ...Object.fromEntries(props.groups.map((g) => [g.key, true])), ...visible };

  // Izris: enaka logika kot Model2DView + robovi za vlečenje in žive mere.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || props.rects.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const shown = props.rects.filter((r) => ensured[gKeyOf(r)]);
    if (shown.length === 0) return;
    const minX = Math.min(0, ...shown.map((r) => r.x));
    const minY = Math.min(0, ...shown.map((r) => r.y));
    const maxX = Math.max(props.dimX, ...shown.map((r) => r.x + r.w));
    const maxY = Math.max(props.dimY, ...shown.map((r) => r.y + r.h));
    const scale = Math.min((cssW - 2 * PAD) / (maxX - minX), (cssH - 2 * PAD) / (maxY - minY));
    const ox = PAD - minX * scale + ((cssW - 2 * PAD) - (maxX - minX) * scale) / 2;
    const oy = PAD - minY * scale + ((cssH - 2 * PAD) - (maxY - minY) * scale) / 2;
    const flipped = props.flipY === true;
    geoRef.current = { scale: scale, ox: ox, oy: oy, maxYmm: maxY };
    const toPx = (v: number) => v * scale;

    for (const g of props.groups) {
      if (!ensured[g.key]) continue;
      for (const r of shown) {
        if (gKeyOf(r) !== g.key) continue;
        const cy = flipped ? oy + toPx(maxY - r.y - r.h) : oy + toPx(r.y);
        ctx.fillStyle = g.color;
        ctx.fillRect(ox + toPx(r.x), cy, Math.max(1, toPx(r.w)), Math.max(1, toPx(r.h)));
      }
    }

    // Oris mere + robovi za vlečenje (X: desni rob; Y: spodaj, pri elevaciji zgoraj).
    const wPx = toPx(props.dimX - minX);
    const hPx = toPx(props.dimY - minY);
    const yEdgePx = flipped ? oy + toPx(maxY - props.dimY) : oy + toPx(props.dimY);
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, wPx, hPx);
    ctx.fillStyle = '#f2a33c';
    if (props.editableX !== false) ctx.fillRect(ox + wPx - 5, oy + hPx / 2 - 5, 10, 10);
    if (props.editableY !== false) ctx.fillRect(ox + wPx / 2 - 5, yEdgePx - 5, 10, 10);
    ctx.fillStyle = '#e6e9ef';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    if (props.editableX !== false) ctx.fillText('↔', ox + wPx - 5, oy + hPx / 2 - 11);
    if (props.editableY !== false) ctx.fillText('↕', ox + wPx / 2 - 10, yEdgePx - 11);

    ctx.fillStyle = '#e6e9ef';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const xVal = live !== null ? live.x : props.dimX;
    const yVal = live !== null ? live.y : props.dimY;
    ctx.fillText(props.labelX + ' = ' + xVal + ' mm', ox + wPx / 2, oy - 8);
    ctx.save();
    ctx.translate(ox - 12, oy + hPx / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(props.labelY + ' = ' + yVal + ' mm', 0, 0);
    ctx.restore();
  }, [props.rects, ensured, props.dimX, props.dimY, props.labelX, props.labelY, props.groups, props.flipY, props.groupBy, props.editableX, props.editableY, live]);

  function gKeyOf(r: Rect2D): string {
    return props.groupBy === 'kind' ? r.kind : r.layer;
  }

  function pxOf(e: { clientX: number; clientY: number }): { px: number; py: number } {
    const canvas = canvasRef.current;
    if (canvas === null) return { px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  }

  function handleHit(px: number, py: number): '' | 'x' | 'y' {
    const g = geoRef.current;
    const rightX = g.ox + props.dimX * g.scale;
    const yEdge =
      props.flipY === true
        ? g.oy + (g.maxYmm - props.dimY) * g.scale
        : g.oy + props.dimY * g.scale;
    const nearRight =
      props.editableX !== false &&
      Math.abs(px - rightX) <= HANDLE &&
      py >= g.oy - HANDLE &&
      py <= g.oy + props.dimY * g.scale + HANDLE;
    const nearY =
      props.editableY !== false &&
      Math.abs(py - yEdge) <= HANDLE &&
      px >= g.ox - HANDLE &&
      px <= rightX + HANDLE;
    if (nearRight && nearY) return 'x';
    return nearRight ? 'x' : nearY ? 'y' : '';
  }

  function onMouseDown(e: ReactMouseEvent<HTMLCanvasElement>): void {
    const { px, py } = pxOf(e);
    const hit = handleHit(px, py);
    lastDownHitRef.current = hit;
    if (hit !== '') {
      dragGeoRef.current = { ...geoRef.current };
      liveRef.current = null;
      setDragging(hit);
    }
  }

  function commit(next: { x: number; y: number }): void {
    if (historyRef.current.length > histIndexRef.current + 1) {
      historyRef.current = historyRef.current.slice(0, histIndexRef.current + 1);
    }
    historyRef.current.push(next);
    if (historyRef.current.length > 50) historyRef.current.shift();
    histIndexRef.current = historyRef.current.length - 1;
    props.onDimChange(next.x, next.y);
  }

  function nudge(dx: number, dy: number): void {
    const x = Math.min(props.maxX, Math.max(props.minX, props.dimX + dx));
    const y = Math.min(props.maxY, Math.max(props.minY, props.dimY + dy));
    commit({ x: x, y: y });
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLCanvasElement>): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        if (histIndexRef.current < historyRef.current.length - 1) {
          histIndexRef.current += 1;
          const v = historyRef.current[histIndexRef.current];
          props.onDimChange(v.x, v.y);
        }
      } else if (histIndexRef.current > 0) {
        histIndexRef.current -= 1;
        const v = historyRef.current[histIndexRef.current];
        props.onDimChange(v.x, v.y);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (histIndexRef.current < historyRef.current.length - 1) {
        histIndexRef.current += 1;
        const v = historyRef.current[histIndexRef.current];
        props.onDimChange(v.x, v.y);
      }
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-step, 0); }
    if (e.key === 'ArrowRight') { e.preventDefault(); nudge(step, 0); }
    if (e.key === 'ArrowUp') { e.preventDefault(); nudge(0, -step); }
    if (e.key === 'ArrowDown') { e.preventDefault(); nudge(0, step); }
  }

  function onCanvasMove(e: ReactMouseEvent<HTMLCanvasElement>): void {
    if (dragging !== '') return;
    const pt = pxOf(e);
    setHover(handleHit(pt.px, pt.py));
  }

  // Okenski poslušalci med vlečenjem: mm se računa iz geometrije ob začetku
  // vlečenja (dragGeoRef), zato preslikava ostane stabilna tudi ko se merilo
  // med preračuni rahlo spremeni. Pri flipY se y pretvori v mm od tal.
  useEffect(() => {
    if (dragging === '') return;
    function onMove(e: MouseEvent): void {
      const canvas = canvasRef.current;
      if (canvas === null) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const g = dragGeoRef.current;
      const mmX = (px - g.ox) / g.scale;
      const mmY = props.flipY === true ? g.maxYmm - (py - g.oy) / g.scale : (py - g.oy) / g.scale;
      const next =
        dragging === 'x'
          ? { x: snapClamp(mmX, snap, props.minX, props.maxX), y: props.dimY }
          : { x: props.dimX, y: snapClamp(mmY, snap, props.minY, props.maxY) };
      liveRef.current = next;
      setLive(next);
    }
    function onUp(): void {
      const lv = liveRef.current;
      if (lv !== null) commit(lv);
      liveRef.current = null;
      setDragging('');
      setLive(null);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, snap, props.dimX, props.dimY, props.minX, props.maxX, props.minY, props.maxY, props.flipY, props.onDimChange]);

  // Klik (brez vlečenja roba) → inspektor elementa pod kurzorjem (modelski mm).
  function onClickInspect(e: ReactMouseEvent<HTMLCanvasElement>): void {
    if (lastDownHitRef.current !== '') {
      lastDownHitRef.current = '';
      return;
    }
    const { px, py } = pxOf(e);
    const g = geoRef.current;
    const mmX = (px - g.ox) / g.scale;
    const mmY = props.flipY === true ? g.maxYmm - (py - g.oy) / g.scale : (py - g.oy) / g.scale;
    for (let i = props.rects.length - 1; i >= 0; i--) {
      const r = props.rects[i];
      if (mmX >= r.x && mmX <= r.x + r.w && mmY >= r.y && mmY <= r.y + r.h) {
        setInfo({ kind: r.kind, layer: r.layer, x: r.x, y: r.y, w: r.w, h: r.h });
        return;
      }
    }
    setInfo(null);
  }

  return (
    <div className="ed-wrap">
      <div className="ed-toolbar">
        <h3>
          Urejevalnik 2D <small>vleci robove — poključanje na {snap} mm</small>
        </h3>
        <div className="ed-snap">
          <span className="muted small">Poključanje:</span>
          {[1, 10, 100].map((s) => (
            <button key={s} className={'ed-chip ' + (snap === s ? 'on' : '')} onClick={() => setSnap(s)}>
              {s} mm
            </button>
          ))}
        </div>
        <div className="layer-toggles">
          {props.groups.map((g) => (
            <label key={g.key} className={'layer-chip ' + (ensured[g.key] ? 'on' : '')}>
              <input
                type="checkbox"
                checked={ensured[g.key]}
                onChange={(e) => setVisible((v) => ({ ...v, [g.key]: e.target.checked }))}
              />
              {g.label}
            </label>
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="ed-canvas"
        tabIndex={0}
        onMouseDown={onMouseDown}
        onMouseMove={onCanvasMove}
        onKeyDown={onKeyDown}
        onClick={onClickInspect}
        style={{ cursor: hover === 'x' ? 'col-resize' : hover === 'y' ? 'row-resize' : 'crosshair' }}
      />
      <p className="muted small">
        Povleci oranžni desni rob ({props.labelX}) ali {props.flipY === true ? 'zgornji' : 'spodnji'} rob ({props.labelY}) —
        vrednost se poključa na {snap} mm in model se takoj preračuna (elementi se postavijo samodejno).
        Klik elementa pokaže podrobnosti. Puščice premaknejo izbrano mer za 1 mm (Shift 10 mm), Ctrl+Z / Ctrl+Y razveljavita.
      </p>
      {info !== null && (
        <div className="ed-info">
          <strong>{info.kind}</strong> <span className="rs-kind">{info.layer}</span>
          <span> · pozicija ({info.x}, {info.y}) mm · mere {info.w} × {info.h} mm (rez {info.w} mm)</span>
          <button onClick={() => setInfo(null)}>Zapri</button>
        </div>
      )}
    </div>
  );
}
