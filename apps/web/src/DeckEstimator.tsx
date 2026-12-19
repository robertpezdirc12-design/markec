import { useEffect, useMemo, useState } from 'react';
import type { DeckParams } from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { generate, buildTopViewRects } from '@markec/cad-kernel';
import { calculate } from '@markec/calc-engine';
import { CATALOG, PRICES, WASTE, DECK, eur } from './demo-data';
import { allRuleSets } from './ruleSetStore';
import SnapshotSave from './SnapshotSave';
import Editor2D from './Editor2D';
import LiveSummary from './LiveSummary';
import Model2DView from './Model2DView';
import Model3DView from './Model3DView';
import NestingView from './NestingView';
import OfferPreview from './OfferPreview';
import WorkOrder from './WorkOrder';
import ProjectBar from './ProjectBar';
import TemplateBar from './TemplateBar';
import type { DeckInputs, MarkecProject } from './project';

function Field({ label, value, onChange, min, max, step }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step ?? 1}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

export default function DeckEstimator({ loadRequest }: { loadRequest?: { project: MarkecProject; token: number } }) {
  const [length, setLength] = useState(DECK.length);
  const [width, setWidth] = useState(DECK.width);
  const [gap, setGap] = useState(DECK.boardGap);
  const [joistSpacing, setJoistSpacing] = useState(DECK.joistSpacing);
  const [laborRate, setLaborRate] = useState(35);
  const [transportKm, setTransportKm] = useState(12);
  const [vatPct, setVatPct] = useState(22);
  const [marginPct, setMarginPct] = useState(18);
  const [ruleSetId, setRuleSetId] = useState<string>('SI');

  const { model, quote, activeRuleSet, error } = useMemo(() => {
    try {
      const params: DeckParams = {
        type: 'DECK',
        length, width,
        boardGap: gap,
        joistSpacing,
        joistSpan: 'WIDTH',
        screwSpacingMm: 500,
        hasFrame: false,
        boardProfileId: DECK.boardProfileId,
        joistProfileId: DECK.joistProfileId,
        fastenerProfileId: DECK.fastenerProfileId,
      };
      const activeRuleSet = allRuleSets().find((r) => r.id === ruleSetId);
      const model = generate(params, {
        catalog: CATALOG, wasteRules: WASTE, prices: PRICES, currency: 'EUR',
        ruleSet: activeRuleSet,
      });
      const quote = calculate(model.bom, { currency: 'EUR', vatPct, defaultMarginPct: marginPct, transportPerKm: 0.5 }, {
        labor: { hoursPerM2: 0.35, ratePerHour: laborRate },
        transportKm,
      });
      return { model, quote, activeRuleSet, error: null as string | null };
    } catch (e) {
      return { model: null, quote: null, activeRuleSet: undefined, error: e instanceof Error ? e.message : String(e) };
    }
  }, [length, width, gap, joistSpacing, laborRate, transportKm, vatPct, marginPct, ruleSetId]);

  const handleProjectLoad = (p: MarkecProject) => {
          const i = p.inputs as DeckInputs;
          setLength(i.length); setWidth(i.width); setGap(i.gap);
          setJoistSpacing(i.joistSpacing); setLaborRate(i.laborRate);
          setTransportKm(i.transportKm); setVatPct(i.vatPct); setMarginPct(i.marginPct);
          setRuleSetId(p.ruleSetId);
  };

  useEffect(() => {
    if (loadRequest !== undefined) handleProjectLoad(loadRequest.project);
  }, [loadRequest?.token]);

  return (
    <section className="panel">
      <h2>Kalkulator terase <small>povezan s CAD jedrom</small></h2>
      <p className="muted">
        Nariši parametre — sistem sam izračuna material, kosovnico, delo in ceno
        (pravilni izračun, ne AI-ocena). DDV / valuta / marža so nastavljivi.
      </p>

      <ProjectBar
        kind="terasa"
        ruleSetId={ruleSetId}
        inputs={{ length, width, gap, joistSpacing, laborRate, transportKm, vatPct, marginPct } satisfies DeckInputs}
        onLoad={handleProjectLoad}
      />
      <TemplateBar
        kind="terasa"
        inputs={{ length, width, gap, joistSpacing, laborRate, transportKm, vatPct, marginPct }}
        ruleSetId={ruleSetId}
        onLoad={handleProjectLoad}
      />

      <div className="grid">
        <Field label="Dolžina (mm)" value={length} onChange={setLength} min={100} max={30000} step={100} />
        <Field label="Širina (mm)" value={width} onChange={setWidth} min={100} max={30000} step={100} />
        <Field label="Razmik desek (mm)" value={gap} onChange={setGap} min={0} max={20} />
        <Field label="Razmik nosilcev (mm)" value={joistSpacing} onChange={setJoistSpacing} min={100} max={800} step={50} />
        <Field label="Ura montaže (€)" value={laborRate} onChange={setLaborRate} min={0} max={200} />
        <Field label="Prevoz (km)" value={transportKm} onChange={setTransportKm} min={0} max={500} />
        <Field label="Marža (%)" value={marginPct} onChange={setMarginPct} min={0} max={100} />
        <Field label="DDV (%)" value={vatPct} onChange={setVatPct} min={0} max={100} />
      </div>

      {model && (
        <Editor2D
          rects={buildTopViewRects(model.params, model.elements)}
          dimX={length}
          dimY={width}
          labelX="Dolžina"
          labelY="Širina"
          minX={100}
          maxX={30000}
          minY={100}
          maxY={30000}
          groups={[
            { key: 'SUBSTRUCTURE', label: 'SUBSTRUCTURE', color: '#4cc38a' },
            { key: 'SURFACE', label: 'SURFACE', color: 'rgba(242, 163, 60, 0.88)' },
            { key: 'FINISH', label: 'FINISH', color: '#d9b06a' },
          ]}
          onDimChange={(x, y) => { setLength(x); setWidth(y); }}
        />
      )}

      <label className="field ruleset-field">
        <span>Konstrukcijski rule_set (ločen od pravil odpada)</span>
        <select value={ruleSetId} onChange={(e) => setRuleSetId(e.target.value)}>
          <option value="">— brez seta (samo splošne hevristike) —</option>
          {allRuleSets().map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · v{r.version} ({r.validFrom})
            </option>
          ))}
        </select>
      </label>

      {activeRuleSet && (
        <div className={`ruleset-box ${activeRuleSet.approvedBy ? '' : 'unapproved'}`}>
          <strong>Uporabljen rule_set: {activeRuleSet.name} · v{activeRuleSet.version}</strong>
          <div className="muted small">Vir: {activeRuleSet.source}</div>
          <div className="muted small">
            Velja od {activeRuleSet.validFrom} ·{' '}
            {activeRuleSet.approvedBy
              ? `Potrdil: ${activeRuleSet.approvedBy}`
              : '⚠️ NEPOTRJEN — manjka potrditev odgovorne osebe'}
          </div>
          {activeRuleSet.manufacturerNotes?.map((n, i) => (
            <div className="small mfg-note" key={i}>Navodilo proizvajalca: {n}</div>
          ))}
        </div>
      )}

      {error && <div className="error">{error}</div>}
      {model && quote && (
        <LiveSummary model={model} quote={quote} warningCount={model.warnings.length} />
      )}

      {model && quote && (
        <div className="results">
          <h3>Kosovnica (samodejna iz CAD)</h3>
          <table>
            <thead>
              <tr><th>Profil</th><th>Kosov</th><th>Skupaj (m)</th><th>Površina (m²)</th><th>Odpad</th></tr>
            </thead>
            <tbody>
              {model.bom.lines.map((l) => (
                <tr key={l.profileId}>
                  <td>{l.name}</td>
                  <td>{l.qty}</td>
                  <td>{(l.totalMm / 1000).toFixed(2)}</td>
                  <td>{l.totalM2 ? l.totalM2.toFixed(2) : '—'}</td>
                  <td>{l.wastePct ? `${l.wastePct} %` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {model.warnings.length > 0 && (
            <ul className="warnings">
              {model.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}

          <div className="disclaimer">
            <strong>Omejitev sistema:</strong> {STATIC_ASSESSMENT_DISCLAIMER}
          </div>

          <h3>Izračun ponudbe</h3>
          <dl className="quote">
            <div><dt>Material</dt><dd>{eur(quote.materialCost)}</dd></div>
            <div><dt>Delo ({quote.laborHours} h)</dt><dd>{eur(quote.installCost)}</dd></div>
            <div><dt>Prevoz</dt><dd>{eur(quote.transport)}</dd></div>
            <div><dt>Marža ({quote.marginPct} %)</dt><dd>{eur(quote.marginAmount)}</dd></div>
            <div className="strong"><dt>Neto</dt><dd>{eur(quote.net)}</dd></div>
            <div><dt>DDV ({quote.vatPct} %)</dt><dd>{eur(quote.vat)}</dd></div>
            <div className="total"><dt>Skupaj z DDV</dt><dd>{eur(quote.gross)}</dd></div>
          </dl>

          <SnapshotSave
            kind="terasa"
            inputs={{ length, width, gap, joistSpacing, laborRate, transportKm, vatPct, marginPct }}
            settings={{ laborRate, transportKm, transportPerKm: 0.5, hoursPerM2: 0.35 }} ruleSet={activeRuleSet} model={model} bom={model.bom} quote={quote} warnings={model.warnings} />
        </div>
      )}

      {model && quote && <Model2DView model={model} />}
      {model && quote && <Model3DView model={model} />}
      {model && quote && <NestingView bom={model.bom} catalog={CATALOG} />}
      {model && quote && (
        <OfferPreview model={model} quote={quote} prices={PRICES} catalog={CATALOG} ruleSet={activeRuleSet} />
      )}
      {model && <WorkOrder model={model} catalog={CATALOG} />}
    </section>
  );
}
