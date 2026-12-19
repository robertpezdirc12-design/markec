// A6: 3D predogled generiranega modela — barve po ElementKind, rotacija kamere.
// Ortografska projekcija na canvas (brez novih odvisnosti). Geometria izhaja
// neposredno iz elementov CAD jedra; 2D risba in DXF ostajata tehnični vir.

import { useEffect, useRef, useState } from 'react';
import type { Element, GeneratedModel } from '@markec/types';

const KIND_COLORS: Record<string, string> = {
  DECK_BOARD: '#d9a25e',
  JOIST: '#4cc38a',
  FRAME: '#b98a4d',
  POST: '#c96f4c',
  RAIL: '#d9b06a',
  SLAT: '#e0a54b',
  STEP_TREAD: '#d9a25e',
  STRINGER: '#4cc38a',
  FASADA_BOARD: '#d9a25e',
  BATTEN: '#4cc38a',
  FASTENER: '#8b93a3',
  FINISH: '#e8c98a',
  OTHER: '#8b93a3',
};

function shade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/** [dx, dy, dz] v modelskih mm — rez je pri večini profilov vzdolž x. */
function boxFor(el: Element, model: GeneratedModel): [number, number, number] | null {
  const [cut, w, h] = el.dims_mm;
  if (cut <= 0 || el.kind === 'FASTENER') return null;
  const p = model.params;
  if (el.kind === 'POST' || el.kind === 'SLAT') return [w, h, cut];
  if (el.kind === 'FASADA_BOARD' || el.kind === 'BATTEN') {
    if (p.type === 'FASADA' && p.orientation === 'HORIZONTAL') return [cut, h, w];
    return [w, h, cut];
  }
  if (el.kind === 'JOIST') {
    if (p.type === 'DECK' && p.joistSpan === 'LENGTH') return [w, cut, h];
    if (p.type === 'NADSTRESHEK') return [w, cut, h];
    return [cut, w, h];
  }
  if (el.kind === 'RAIL') {
    if (p.type === 'BALKON' && el.position_mm[1] < p.width - 1) return [w, cut, h];
    return [cut, w, h];
  }
  if (el.kind === 'STEP_TREAD') return [p.type === 'STAIRS' ? p.treadDepth : cut, cut, h];
  return [cut, w, h];
}

interface P3 { x: number; y: number; z: number }
interface P2 { sx: number; sy: number; depth: number }

function project(p: P3, yaw: number, pitch: number, zoom: number, cx: number, cy: number): P2 {
  const X = p.x * Math.cos(yaw) + p.y * Math.sin(yaw);
  const Y = -p.x * Math.sin(yaw) + p.y * Math.cos(yaw);
  return {
    sx: cx + X * zoom,
    sy: cy + (Y * Math.sin(pitch) - p.z * Math.cos(pitch)) * zoom,
    depth: Y * Math.cos(pitch) + p.z * Math.sin(pitch),
  };
}

const FACES: Array<{ idx: number[]; factor: number }> = [
  { idx: [0, 2, 3, 1], factor: 0.68 }, // spodaj
  { idx: [4, 5, 7, 6], factor: 1.14 }, // zgoraj
  { idx: [0, 1, 5, 4], factor: 0.92 }, // y = y0
  { idx: [2, 6, 7, 3], factor: 0.82 }, // y = y1
  { idx: [0, 4, 6, 2], factor: 0.98 }, // x = x0
  { idx: [1, 3, 7, 5], factor: 0.86 }, // x = x1
];

export default function Model3DView({ model }: { model: GeneratedModel }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [yaw, setYaw] = useState(0.7);
  const [pitch, setPitch] = useState(0.68);
  const [zoom, setZoom] = useState(1);

  const boxes = model.elements
    .map((el) => ({ el, size: boxFor(el, model) }))
    .filter((b): b is { el: Element; size: [number, number, number] } => b.size !== null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || boxes.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Težišče modela v modelskih mm → izris okoli središča.
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const b of boxes) {
      const [x, y, z] = b.el.position_mm;
      const [dx, dy, dz] = b.size;
      minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x + dx); maxY = Math.max(maxY, y + dy); maxZ = Math.max(maxZ, z + dz);
    }
    const mid = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
    const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
    const autoZoom = Math.min(cssW - 70, cssH - 70) / span;
    const z = autoZoom * zoom;
    const cx = cssW / 2;
    const cy = cssH / 2;

    const items = boxes.map((b) => {
      const [x, y, pz] = b.el.position_mm;
      const [dx, dy, dz] = b.size;
      const o = { x: x - mid.x, y: y - mid.y, z: pz - mid.z };
      const corners: P3[] = [
        o,
        { x: o.x + dx, y: o.y, z: o.z },
        { x: o.x, y: o.y + dy, z: o.z },
        { x: o.x + dx, y: o.y + dy, z: o.z },
        { x: o.x, y: o.y, z: o.z + dz },
        { x: o.x + dx, y: o.y, z: o.z + dz },
        { x: o.x, y: o.y + dy, z: o.z + dz },
        { x: o.x + dx, y: o.y + dy, z: o.z + dz },
      ];
      const projected = corners.map((c) => project(c, yaw, pitch, z, cx, cy));
      const center = project(
        { x: o.x + dx / 2, y: o.y + dy / 2, z: o.z + dz / 2 },
        yaw, pitch, z, cx, cy,
      );
      return { el: b.el, projected, center };
    });

    // Slikarjev algoritem: oddaljeni elementi prvi.
    items.sort((a, b) => a.center.depth - b.center.depth);
    for (const it of items) {
      const color = KIND_COLORS[it.el.kind] ?? '#8b93a3';
      const faces = FACES.map((f) => ({
        ...f,
        depth: f.idx.reduce((s, i) => s + it.projected[i].depth, 0) / f.idx.length,
      })).sort((a, b) => a.depth - b.depth);
      for (const f of faces) {
        ctx.beginPath();
        ctx.moveTo(it.projected[f.idx[0]].sx, it.projected[f.idx[0]].sy);
        for (let i = 1; i < f.idx.length; i++) ctx.lineTo(it.projected[f.idx[i]].sx, it.projected[f.idx[i]].sy);
        ctx.closePath();
        ctx.fillStyle = shade(color, f.factor);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,17,21,0.55)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }
  }, [boxes, yaw, pitch, zoom]);

  useEffect(() => {
    function onMove(e: MouseEvent): void {
      const d = dragRef.current;
      if (d === null) return;
      setYaw((v) => v + (e.clientX - d.x) * 0.008);
      setPitch((v) => Math.min(1.55, Math.max(0.05, v - (e.clientY - d.y) * 0.005)));
      dragRef.current = { x: e.clientX, y: e.clientY };
    }
    function onUp(): void {
      dragRef.current = null;
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const kinds = Array.from(new Set(boxes.map((b) => b.el.kind)));

  return (
    <section className="panel view3d">
      <h3>
        3D predogled <small>barve po vrsti elementa · vleci za rotacijo · kolešček za povečavo</small>
      </h3>
      <div className="view3d-toolbar">
        <button onClick={() => { setYaw(0.7); setPitch(0.68); setZoom(1); }}>Izometrijsko</button>
        <button onClick={() => { setPitch(1.55); setZoom(1); }}>Zgoraj</button>
        <button onClick={() => { setYaw(0); setPitch(0.05); }}>Spredaj</button>
        <span className="muted small">
          {model.elements.length} elementov · {boxes.length} v 3D ·{' '}
          {Math.round((yaw * 180) / Math.PI)}° / {Math.round((pitch * 180) / Math.PI)}° · {Math.round(zoom * 100)} %
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="view3d-canvas"
        onMouseDown={(e) => { dragRef.current = { x: e.clientX, y: e.clientY }; }}
        onWheel={(e) => {
          const factor = e.deltaY > 0 ? 0.92 : 1.08;
          setZoom((v) => Math.min(4, Math.max(0.3, v * factor)));
        }}
      />
      <div className="view3d-legend">
        {kinds.map((k) => (
          <span key={k}>
            <i style={{ background: KIND_COLORS[k] ?? '#8b93a3' }} /> {k}
          </span>
        ))}
      </div>
      <p className="muted small">
        Shemski predogled iz parametričnih elementov — za natančne mere in izdelavo uporabi 2D risbo in DXF.
      </p>
    </section>
  );
}
