import { useEffect, useMemo, useState } from 'react';
import type { BalkonParams, ConstructionParams, DeckParams, FasadaParams, FenceParams, GeneratedModel, NadstreshekParams, Profile, StairsParams } from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { buildNestingPlan } from '@markec/bom-nesting';
import { type ChecklistItem, loadChecklist, saveChecklist } from './project';

interface Props {
  model: GeneratedModel;
  catalog: Profile[];
}

/** Tiskanje osami NATANČNO en dokument (ponudba ali delovni nalog). */
function printDoc(cls: 'print-offer' | 'print-wo'): void {
  document.body.classList.add(cls);
  const cleanup = () => {
    document.body.classList.remove(cls);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // Zaščita, če afterprint ne sproži (nekateri brskalniki ob preklicu).
  window.setTimeout(cleanup, 3000);
}

/**
 * Work order (delovni nalog) for the installer — BACKLOG B5.
 * Production document: mounting steps generated from the model, cut list from
 * the nesting plan, BOM — deliberately WITHOUT prices (the installer doc is
 * not a commercial document). The confirmation flow (C3) connects here once
 * the mobile app exists.
 */
export default function WorkOrder({ model, catalog }: Props) {
  const params = model.params as ConstructionParams;
  const isDeck = params.type === 'DECK';
  const nameOf = (id: string) => catalog.find((p) => p.id === id)?.name ?? id;
  const today = new Date().toLocaleDateString('sl-SI');

  // Persistenca preveritvenega seznama po podpisu konstrukcije (C3 vzorec).
  const sig = isDeck
    ? `DECK-${(params as DeckParams).length}x${(params as DeckParams).width}`
    : params.type === 'STAIRS'
      ? `STAIRS-${(params as StairsParams).totalRise}x${(params as StairsParams).width}`
      : params.type === 'FASADA'
        ? `FASADA-${(params as FasadaParams).length}x${(params as FasadaParams).height}`
        : params.type === 'BALKON'
          ? `BALKON-${(params as BalkonParams).length}x${(params as BalkonParams).width}`
          : params.type === 'NADSTRESHEK'
            ? `NADSTRESHEK-${(params as NadstreshekParams).length}x${(params as NadstreshekParams).depth}`
            : `FENCE-${(params as FenceParams).length}x${(params as FenceParams).height}`;

  // Element counts by kind (qty-aware for fasteners).
  const countOf = (kind: string) =>
    model.elements.filter((e) => e.kind === kind).reduce((s, e) => s + e.qty, 0);

  // Mounting steps generated from the params — later: ordered checklist in the
  // mobile app with photo confirmation (BACKLOG C1/C3).
  const steps = useMemo<string[]>(() => {
    if (isDeck) {
      const p = params as DeckParams;
      const joists = countOf('JOIST');
      const boards = countOf('DECK_BOARD');
      const frames = countOf('FRAME');
      const out = [
        `Pripravi podkonstrukcijo: ${joists} nosilcev po ${p.joistSpan === 'WIDTH' ? p.width : p.length} mm, razmik ${p.joistSpacing} mm (smer: ${p.joistSpan === 'WIDTH' ? 'čez širino' : 'po dolžini'}).`,
        `Polagi deske: ${boards} kos po ${p.length} mm, razmik med deskami ${p.boardGap} mm.`,
      ];
      if (frames > 0) out.push(`Pritrdi robni okvir: ${frames} profilov ob vseh straneh.`);
      out.push(`Pritrdi deske: ${countOf('FASTENER')} vijakov (cca. 4 kos/m²).`);
      return out;
    }
    if (params.type === 'STAIRS') {
      const p = params as StairsParams;
      const steps = countOf('STEP_TREAD');
      const riser = Math.round((p.totalRise / steps) * 10) / 10;
      const stringerLen = model.elements.find((e) => e.kind === 'STRINGER')?.cutLengthMm ?? 0;
      return [
        `Pritrdi stranska nosilca (stringerja): 2 kos po ${stringerLen} mm (razrez po hipotenuzi).`,
        `Pritrdi stopnice: ${steps} kos po ${p.width} mm, višina stopnje ${riser} mm (kontroliraj višino vsake stopnice po merilu).`,
        `Pritrdi: ${countOf('FASTENER')} vijakov (4 na stopnico).`,
      ];
    }
    if (params.type === 'BALKON') {
      const p = params as BalkonParams;
      return [
        `Pripravi podkonstrukcijo plošče: ${countOf('JOIST')} nosilcev po ${p.width} mm, razmik ${p.joistSpacing} mm (smer čez globino balkona).`,
        `Polagi deske plošče: ${countOf('DECK_BOARD')} kos po ${p.length} mm, razmik ${p.boardGap} mm (pazite na padec za odvodnjavanje).`,
        `Postavi stebre ograje: ${countOf('POST')} kos po ${p.railHeight} mm na 3 odprtih robovih (fasadna stran zaprta), razmik ${p.postSpacing} mm — kontroliraj plumb.`,
        `Pritrdi vodoravne letve: ${p.railCount} kos na polje (višine po ${Math.round(p.railHeight / (p.railCount + 1))} mm).`,
        `Namesti navpične letve: ${countOf('SLAT')} kos po ${p.railHeight} mm, razmik ${p.slatSpacing} mm.`,
        `Pritrdi: ${countOf('FASTENER')} vijakov.`,
      ];
    }
    if (params.type === 'NADSTRESHEK') {
      const p = params as NadstreshekParams;
      const drop = p.wallHeight - p.frontHeight;
      const slopePct = Math.round((drop / p.depth) * 1000) / 10;
      const rafterLen = Math.round(Math.sqrt(p.depth ** 2 + drop ** 2));
      return [
        `Pritrdi stensko letev: ${countOf('FRAME')} kos po ${p.length} mm na višini ${p.wallHeight} mm (ravnaj po višinomeru).`,
        `Postavi sprednje stebre: ${countOf('POST')} kos po ${p.frontHeight} mm, razmik ${p.postSpacing} mm (kontroliraj plumb).`,
        `Pritrdi špirovce: ${countOf('JOIST')} kos po ${rafterLen} mm (razrez po hipotenuzi), razmik ${p.rafterSpacing} mm — padec ${slopePct} %.`,
        `Pritrdi prečne letve: ${countOf('RAIL')} kos po ${p.length} mm, razmik ${p.purlinSpacing} mm (kontroliraj višino vsake letve po merilu).`,
        `Pritrdi: ${countOf('FASTENER')} vijakov (preseki špirovec × letva).`,
      ];
    }
    if (params.type === 'FASADA') {
      const p = params as FasadaParams;
      const vertical = p.orientation === 'VERTICAL';
      const boards = countOf('FASADA_BOARD');
      const battens = countOf('BATTEN');
      return [
        `Namesti rešetko (podkonstrukcijo): ${battens} profilov po ${vertical ? p.length : p.height} mm, razmik ${p.battenSpacing} mm (ravnaj po vrvi, kontroliraj ravnost).`,
        `Pritrdi oblogovne deske: ${boards} kos po ${vertical ? p.height : p.length} mm, smer ${vertical ? 'navpična' : 'vodoravna'}, razmik med deskami ${p.boardGap} mm (raztezek).`,
        `Pritrdi: ${countOf('FASTENER')} sponk/vijakov (1 na presek deska × rešetka).`,
      ];
    }
    const p = params as FenceParams;
    const posts = countOf('POST');
    const bays = Math.max(0, posts - 1);
    return [
      `Postavi stebre: ${posts} kos po ${p.height} mm, razmik ${p.postSpacing} mm (ravnaj po vrvi, kontroliraj plumb).`,
      `Pritrdi vodoravne letve: ${p.railCount} kos na polje × ${bays} polj.`,
      `Namesti navpične letve: ${countOf('SLAT')} kos po ${p.height} mm, razmik ${p.slatSpacing} mm.`,
      `Pritrdi: ${countOf('FASTENER')} vijakov.`,
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  // Preveritveni seznam: stanje se ohrani po podpisu konstrukcije in se
  // uskladi, če se število korakov spremeni (npr. okvir dodan/odstranjen).
  const [items, setItems] = useState<ChecklistItem[]>(() => {
    const saved = loadChecklist(sig);
    const base = steps.map(() => ({ done: false, note: '' }));
    if (!saved) return base;
    return base.map((_, i) => saved[i] ?? { done: false, note: '' });
  });
  useEffect(() => {
    setItems((prev) => {
      const next = steps.map((_, i) => prev[i] ?? { done: false, note: '' });
      return next.length === prev.length && next.every((n, i) => n === prev[i]) ? prev : next;
    });
  }, [steps, sig]);
  useEffect(() => {
    saveChecklist(sig, items);
  }, [items, sig]);

  const doneCount = items.filter((i) => i.done).length;

  // Cut list: group identical bar patterns from the nesting plan.
  const cutList = useMemo(() => {
    const plans = buildNestingPlan(model.bom, catalog);
    return plans.map((plan) => {
      const groups = new Map<string, { bars: number; pieces: number }>();
      for (const line of plan.lines) {
        const pattern = line.cuts
          .map((c) => `${c.end - c.start}`)
          .sort((a, b) => Number(b) - Number(a))
          .join(' + ');
        const g = groups.get(pattern) ?? { bars: 0, pieces: 0 };
        g.bars += 1;
        g.pieces += line.piecesPerBar;
        groups.set(pattern, g);
      }
      return {
        profileId: plan.profileId,
        stockBarMm: plan.stockBarMm,
        barsNeeded: plan.barsNeeded,
        groups: [...groups.entries()].map(([pattern, g]) => ({ pattern, ...g })),
      };
    });
  }, [model, catalog]);

  return (
    <div className="offer-wrap">
      <div className="offer-actions">
        <button type="button" className="print-btn" onClick={() => printDoc('print-wo')}>
          Natisni delovni nalog
        </button>
        <span className="muted small">Dokument za monterja — brez cen, s seznamom rezov in koraki.</span>
      </div>

      <div className="offer-doc workorder-doc">
        <header className="offer-head">
          <div className="offer-brand">MARKEC <span className="wo-tag">DELOVNI NALOG</span></div>
          <div className="offer-meta">
            <div>DN št.: <strong>DN-2026-0001 (vzorec)</strong></div>
            <div>Datum: {today}</div>
          </div>
        </header>

        <div className="offer-parties">
          <label>
            <span>Objekt / lokacija:</span>
            <input type="text" placeholder="npr. hiša, Kranj" />
          </label>
          <label>
            <span>Montiralec:</span>
            <input type="text" placeholder="ime monterja" />
          </label>
        </div>

        <h4>1 · Konstrukcija</h4>
        <table>
          <tbody>
            {isDeck ? (
              <>
                <tr><td>Tip</td><td>WPC terasa</td></tr>
                <tr><td>Mere</td><td>{(params as DeckParams).length} × {(params as DeckParams).width} mm</td></tr>
                <tr><td>Razmik podkonstrukcije</td><td>{(params as DeckParams).joistSpacing} mm</td></tr>
              </>
            ) : params.type === 'STAIRS' ? (
              <>
                <tr><td>Tip</td><td>WPC stopnice</td></tr>
                <tr><td>Višinska razlika</td><td>{(params as StairsParams).totalRise} mm</td></tr>
                <tr><td>Globina × širina stopnice</td><td>{(params as StairsParams).treadDepth} × {(params as StairsParams).width} mm</td></tr>
              </>
            ) : params.type === 'FASADA' ? (
              <>
                <tr><td>Tip</td><td>WPC fasadna obloga</td></tr>
                <tr><td>Mere</td><td>{(params as FasadaParams).length} × {(params as FasadaParams).height} mm</td></tr>
                <tr><td>Smer obloge / razmik rešetke</td><td>{(params as FasadaParams).orientation === 'VERTICAL' ? 'navpična' : 'vodoravna'} / {(params as FasadaParams).battenSpacing} mm</td></tr>
              </>
            ) : params.type === 'BALKON' ? (
              <>
                <tr><td>Tip</td><td>WPC balkon (plošča + ograja)</td></tr>
                <tr><td>Mere</td><td>{(params as BalkonParams).length} × {(params as BalkonParams).width} mm</td></tr>
                <tr><td>Višina ograje / razmik stebrov</td><td>{(params as BalkonParams).railHeight} / {(params as BalkonParams).postSpacing} mm</td></tr>
              </>
            ) : params.type === 'NADSTRESHEK' ? (
              <>
                <tr><td>Tip</td><td>WPC nadstrešek (lean-to)</td></tr>
                <tr><td>Mere</td><td>{(params as NadstreshekParams).length} × {(params as NadstreshekParams).depth} mm</td></tr>
                <tr><td>Višina stena / rob</td><td>{(params as NadstreshekParams).wallHeight} / {(params as NadstreshekParams).frontHeight} mm</td></tr>
              </>
            ) : (
              <>
                <tr><td>Tip</td><td>WPC ograja</td></tr>
                <tr><td>Mere</td><td>{(params as FenceParams).length} × {(params as FenceParams).height} mm</td></tr>
                <tr><td>Razmik stebrov / letva</td><td>{(params as FenceParams).postSpacing} / {(params as FenceParams).slatSpacing} mm</td></tr>
              </>
            )}
          </tbody>
        </table>

        <h4>2 · Koraki montaže (zaporedje obvezno) <span className="wo-progress">{doneCount}/{items.length} opravljeno</span></h4>
        <ol className="wo-steps">
          {steps.map((s, i) => (
            <li key={i} className={items[i]?.done ? 'wo-done' : ''}>
              <label className="wo-step">
                <input
                  type="checkbox"
                  checked={items[i]?.done ?? false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setItems((prev) => prev.map((it, k) => (k === i ? { ...it, done: checked } : it)));
                  }}
                />
                <span className="wo-mark">{items[i]?.done ? '✔' : '☐'}</span>
                {s}
              </label>
              <input
                type="text"
                className="wo-note"
                placeholder="opomba monterja (nepravilnosti, meritev na mestu …)"
                value={items[i]?.note ?? ''}
                onChange={(e) => {
                  const note = e.target.value;
                  setItems((prev) => prev.map((it, k) => (k === i ? { ...it, note } : it)));
                }}
              />
            </li>
          ))}
        </ol>

        <h4>3 · Seznam rezov (iz optimiziranega razreza, kerf 3 mm)</h4>
        <table>
          <thead>
            <tr><th>Profil</th><th>Razrez palice ({'<'}mm)</th><th>Palic</th><th>Kosov</th></tr>
          </thead>
          <tbody>
            {cutList.map((cl) => (
              cl.groups.map((g, gi) => (
                <tr key={`${cl.profileId}-${gi}`}>
                  <td>{gi === 0 ? nameOf(cl.profileId) : ''}</td>
                  <td>{g.pattern} mm</td>
                  <td>{g.bars}</td>
                  <td>{g.pieces}</td>
                </tr>
              ))
            ))}
          </tbody>
        </table>
        <p className="small muted">
          Standardna palica po profilu ({cutList.map((c) => `${nameOf(c.profileId)}: ${c.stockBarMm} mm`).join('; ')}).
          Odpadek palice uporabi za krajše kose naslednje postavke, če je profil enak.
        </p>

        <h4>4 · Material na objektu (kosovnica)</h4>
        <table>
          <thead>
            <tr><th>Profil</th><th>Kosov / količina</th><th>Skupaj (m)</th></tr>
          </thead>
          <tbody>
            {model.bom.lines.map((l) => (
              <tr key={l.profileId}>
                <td>{l.name}</td>
                <td>{l.qty} kos</td>
                <td>{l.totalMm ? (l.totalMm / 1000).toFixed(2) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="offer-disclaimer">
          <strong>Omejitev naloga:</strong> {STATIC_ASSESSMENT_DISCLAIMER}
        </div>

        <div className="offer-sign">
          <div>Objekt predan monterju: ______________________</div>
          <div>Potrdilo monterja (ob zaključku): ______________________</div>
        </div>
      </div>
    </div>
  );
}
