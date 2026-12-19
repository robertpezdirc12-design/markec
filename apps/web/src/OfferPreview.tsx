import { useEffect, useMemo, useRef, useState } from 'react';
import type { BalkonParams, ConstructionParams, DeckParams, FasadaParams, FenceParams, GeneratedModel, MaterialPrice, NadstreshekParams, Profile, Quote, RuleSet, StairsParams } from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { lineCost } from '@markec/calc-engine';
import { buildTopViewRects, buildFenceElevationRects, buildStairsElevationRects, buildFasadaElevationRects, buildBalkonTopViewRects, buildNadstreshekTopViewRects, type Rect2D } from '@markec/cad-kernel';
import { buildNestingPlan } from '@markec/bom-nesting';
import { eur } from './demo-data';

interface Props {
  model: GeneratedModel;
  quote: Quote;
  prices: MaterialPrice[];
  catalog?: Profile[];
  ruleSet?: RuleSet;
}

/** Print-style drawing inside the offer document (dark strokes on white). */
function OfferDrawing({ model }: { model: GeneratedModel }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
    const cssH = 190;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const minX = Math.min(...rects.map((r) => r.x));
    const minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.w));
    const maxY = Math.max(...rects.map((r) => r.y + r.h));
    const pad = 18;
    const scale = Math.min((cssW - 2 * pad) / (maxX - minX), (cssH - 2 * pad) / (maxY - minY));
    const ox = pad - minX * scale + ((cssW - 2 * pad) - (maxX - minX) * scale) / 2;
    const oy = pad - minY * scale + ((cssH - 2 * pad) - (maxY - minY) * scale) / 2;
    const toPx = (v: number) => v * scale;
    const toCanvasY = (r: Rect2D) => (isFence || isStairs || isFasada ? maxY - r.y - r.h : r.y);

    // Print style: dark outline per member, thicker for posts.
    ctx.strokeStyle = '#333';
    for (const r of rects) {
      ctx.lineWidth = r.kind === 'POST' ? 1.5 : 0.7;
      ctx.strokeRect(ox + toPx(r.x), oy + toPx(toCanvasY(r)), Math.max(0.5, toPx(r.w)), Math.max(0.5, toPx(r.h)));
    }
    // Ground line for elevations (fence/stairs/facade).
    if (isFence || isStairs || isFasada) {
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy + toPx(maxY));
      ctx.lineTo(ox + toPx(maxX - minX), oy + toPx(maxY));
      ctx.stroke();
    }
  }, [rects, isFence, isStairs, isFasada]);

  if (rects.length === 0) return null;
  return <canvas ref={canvasRef} className="offer-drawing" />;
}

/**
 * Document-style offer preview (BACKLOG B3): drawing, params, BOM with per-line
 * costs, quote breakdown, rule_set citation and the fixed disclaimer.
 * "Natisni" uses the browser print dialog (Save as PDF) via print CSS that
 * isolates .offer-doc on the page.
 */
export default function OfferPreview({ model, quote, prices, catalog, ruleSet }: Props) {
  const [client, setClient] = useState('');
  const [object_, setObject_] = useState('');
  const params = model.params as ConstructionParams;
  const isDeck = params.type === 'DECK';
  const isStairs = params.type === 'STAIRS';
  const today = new Date().toLocaleDateString('sl-SI');
  const nameOf = (id: string) => catalog?.find((p) => p.id === id)?.name ?? id;
  // Št. stopenj (enaka izpeljava kot jedro) — za parametrski pregled stopnic.
  const stairSteps = isStairs
    ? Math.max(1, Math.round((params as StairsParams).totalRise / 175))
    : 0;
  // Razrez (nesting) — samo kadar je podan katalog (palice po profilu).
  const nesting = useMemo(
    () => (catalog ? buildNestingPlan(model.bom, catalog) : []),
    [catalog, model.bom],
  );

  return (
    <div className="offer-wrap">
      <div className="offer-actions">
        <button
          type="button"
          className="print-btn"
          onClick={() => {
            document.body.classList.add('print-offer');
            const cleanup = () => {
              document.body.classList.remove('print-offer');
              window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            window.print();
            window.setTimeout(cleanup, 3000);
          }}
        >
          Natisni / Shrani kot PDF
        </button>
        <span className="muted small">Tisk se izpiše samo dokument ponudbe (brez aplikacije).</span>
      </div>

      <div className="offer-doc">
        <header className="offer-head">
          <div className="offer-brand">MARKEC</div>
          <div className="offer-meta">
            <div>Ponudba št.: <strong>PON-2026-0001 (vzorec)</strong></div>
            <div>Datum: {today}</div>
            <div>Veljavnost: 30 dni</div>
          </div>
        </header>

        <div className="offer-parties">
          <label>
            <span>Naročnik:</span>
            <input
              type="text"
              value={client}
              placeholder="ime priimek / podjetje"
              onChange={(e) => setClient(e.target.value)}
            />
          </label>
          <label>
            <span>Objekt / lokacija:</span>
            <input
              type="text"
              value={object_}
              placeholder="npr. terasa, Ljubljana"
              onChange={(e) => setObject_(e.target.value)}
            />
          </label>
        </div>

        <h4>1 · Parametri konstrukcije</h4>
        <table>
          <tbody>
            {isDeck ? (
              <>
                <tr><td>Tip</td><td>WPC terasa</td></tr>
                <tr><td>Mere (L × Š)</td><td>{(params as DeckParams).length} × {(params as DeckParams).width} mm</td></tr>
                <tr><td>Razmik desek</td><td>{(params as DeckParams).boardGap} mm</td></tr>
                <tr><td>Razmik podkonstrukcije</td><td>{(params as DeckParams).joistSpacing} mm</td></tr>
              </>
            ) : isStairs ? (
              <>
                <tr><td>Tip</td><td>WPC stopnice</td></tr>
                <tr><td>Višinska razlika</td><td>{(params as StairsParams).totalRise} mm</td></tr>
                <tr><td>Stopnice</td><td>{stairSteps} × {(Math.round(((params as StairsParams).totalRise / stairSteps) * 10) / 10).toFixed(1)} mm višine</td></tr>
                <tr><td>Globina × širina stopnice</td><td>{(params as StairsParams).treadDepth} × {(params as StairsParams).width} mm</td></tr>
              </>
            ) : params.type === 'FASADA' ? (
              <>
                <tr><td>Tip</td><td>WPC fasadna obloga</td></tr>
                <tr><td>Mere (Š × V)</td><td>{(params as FasadaParams).length} × {(params as FasadaParams).height} mm</td></tr>
                <tr><td>Smer obloge</td><td>{(params as FasadaParams).orientation === 'VERTICAL' ? 'navpična' : 'vodoravna'}</td></tr>
                <tr><td>Razmik desk / rešetke</td><td>{(params as FasadaParams).boardGap} / {(params as FasadaParams).battenSpacing} mm</td></tr>
              </>
            ) : params.type === 'BALKON' ? (
              <>
                <tr><td>Tip</td><td>WPC balkon (plošča + ograja)</td></tr>
                <tr><td>Mere (L × globina)</td><td>{(params as BalkonParams).length} × {(params as BalkonParams).width} mm</td></tr>
                <tr><td>Višina ograje</td><td>{(params as BalkonParams).railHeight} mm</td></tr>
                <tr><td>Razmik stebrov / letva</td><td>{(params as BalkonParams).postSpacing} / {(params as BalkonParams).slatSpacing} mm</td></tr>
              </>
            ) : params.type === 'NADSTRESHEK' ? (
              <>
                <tr><td>Tip</td><td>WPC nadstrešek (lean-to)</td></tr>
                <tr><td>Mere (L × globina)</td><td>{(params as NadstreshekParams).length} × {(params as NadstreshekParams).depth} mm</td></tr>
                <tr><td>Višina stena / rob</td><td>{(params as NadstreshekParams).wallHeight} / {(params as NadstreshekParams).frontHeight} mm</td></tr>
                <tr><td>Razmik špirovcev / letev</td><td>{(params as NadstreshekParams).rafterSpacing} / {(params as NadstreshekParams).purlinSpacing} mm</td></tr>
              </>
            ) : (
              <>
                <tr><td>Tip</td><td>WPC ograja</td></tr>
                <tr><td>Mere (L × H)</td><td>{(params as FenceParams).length} × {(params as FenceParams).height} mm</td></tr>
                <tr><td>Razmik stebrov</td><td>{(params as FenceParams).postSpacing} mm</td></tr>
                <tr><td>Vodoravne letve / razmik letva</td><td>{(params as FenceParams).railCount} kos / {(params as FenceParams).slatSpacing} mm</td></tr>
              </>
            )}
            <tr><td>Površina (iz CAD)</td><td>{model.bom.totals.totalM2.toFixed(2)} m²</td></tr>
          </tbody>
        </table>

        <h4>2 · Tehnična risba (iz CAD jedra)</h4>
        <OfferDrawing model={model} />

        <h4>3 · Kosovnica (samodejno iz CAD jedra)</h4>
        <table>
          <thead>
            <tr><th>Profil</th><th>Kosov</th><th>Skupaj (m)</th><th>Zahtevek z odpadom</th><th>Cena</th></tr>
          </thead>
          <tbody>
            {model.bom.lines.map((l) => (
              <tr key={l.profileId}>
                <td>{l.name}</td>
                <td>{l.qty}</td>
                <td>{l.totalMm ? (l.totalMm / 1000).toFixed(2) : '—'}</td>
                <td>{l.wastePct ? `+ ${l.wastePct} % odpad` : '—'}</td>
                <td className="num">{eur(lineCost(l, prices))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h4>4 · Razrez (plan rezanja po palicah)</h4>
        {nesting.length > 0 ? (
          <table>
            <thead>
              <tr><th>Profil</th><th>Palic</th><th>Palica (mm)</th><th>Kosov skupaj</th><th>Izkoriščenost</th></tr>
            </thead>
            <tbody>
              {nesting.map((n) => (
                <tr key={n.profileId}>
                  <td>{nameOf(n.profileId)}</td>
                  <td>{n.barsNeeded}</td>
                  <td>{n.stockBarMm}</td>
                  <td>{n.piecesNeeded}</td>
                  <td className="num">{n.utilizationPct} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="small muted">Razrez ni na voljo (katalog palic ni podan).</p>
        )}

        <h4>5 · Izračun</h4>
        <table className="quote-tbl">
          <tbody>
            <tr><td>Material</td><td className="num">{eur(quote.materialCost)}</td></tr>
            <tr><td>Montaža ({quote.laborHours} h)</td><td className="num">{eur(quote.installCost)}</td></tr>
            <tr><td>Prevoz</td><td className="num">{eur(quote.transport)}</td></tr>
            <tr><td>Marža ({quote.marginPct} %)</td><td className="num">{eur(quote.marginAmount)}</td></tr>
            <tr className="strong"><td>Neto</td><td className="num">{eur(quote.net)}</td></tr>
            <tr><td>DDV ({quote.vatPct} %)</td><td className="num">{eur(quote.vat)}</td></tr>
            <tr className="total"><td>Skupaj z DDV</td><td className="num">{eur(quote.gross)}</td></tr>
          </tbody>
        </table>

        {ruleSet && (
          <>
            <h4>6 · Uporabljeni konstrukcijski pravilnik (rule_set)</h4>
            <p className="small">
              {ruleSet.name} · različica {ruleSet.version} · vir: {ruleSet.source} · velja od {ruleSet.validFrom}
              {ruleSet.approvedBy ? ` · potrdil: ${ruleSet.approvedBy}` : ' · ⚠️ NEPOTRJEN'}
            </p>
          </>
        )}

        {model.warnings.length > 0 && (
          <>
            <h4>Opozorila</h4>
            <ul className="small offer-warnings">
              {model.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </>
        )}

        <div className="offer-disclaimer">
          <strong>Omejitev ponudbe:</strong> {STATIC_ASSESSMENT_DISCLAIMER}
        </div>

        <div className="offer-sign">
          <div>Ponudbo pripravil: ______________________</div>
          <div>Sprejem naročnika: ______________________</div>
        </div>
      </div>
    </div>
  );
}
