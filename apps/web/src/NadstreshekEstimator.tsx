import { useEffect, useMemo, useState } from 'react';
import type { NadstreshekParams, RuleSet } from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { generate, buildNadstreshekTopViewRects } from '@markec/cad-kernel';
import { calculate } from '@markec/calc-engine';
import { CATALOG, PRICES, WASTE, NADSTRESHEK, eur } from './demo-data';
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
import type { MarkecProject, NadstreshekInputs } from './project';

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

export default function NadstreshekEstimator({ loadRequest }: { loadRequest?: { project: MarkecProject; token: number } }) {
  const [length, setLength] = useState(NADSTRESHEK.length);
  const [depth, setDepth] = useState(NADSTRESHEK.depth);
  const [wallHeight, setWallHeight] = useState(NADSTRESHEK.wallHeight);
  const [frontHeight, setFrontHeight] = useState(NADSTRESHEK.frontHeight);
  const [rafterSpacing, setRafterSpacing] = useState(NADSTRESHEK.rafterSpacing);
  const [purlinSpacing, setPurlinSpacing] = useState(NADSTRESHEK.purlinSpacing);
  const [postSpacing, setPostSpacing] = useState(NADSTRESHEK.postSpacing);
  const [laborRate, setLaborRate] = useState(35);
  const [transportKm, setTransportKm] = useState(12);
  const [vatPct, setVatPct] = useState(22);
  const [marginPct, setMarginPct] = useState(18);
  const [ruleSetId, setRuleSetId] = useState<string>('SI');

  const { model, quote, activeRuleSet, error } = useMemo(() => {
    try {
      const params: NadstreshekParams = {
        type: 'NADSTRESHEK',
        length,
        depth,
        wallHeight,
        frontHeight,
        rafterSpacing,
        purlinSpacing,
        postSpacing,
        rafterProfileId: NADSTRESHEK.rafterProfileId,
        purlinProfileId: NADSTRESHEK.purlinProfileId,
        postProfileId: NADSTRESHEK.postProfileId,
        wallPlateProfileId: NADSTRESHEK.wallPlateProfileId,
        fastenerProfileId: NADSTRESHEK.fastenerProfileId,
      };
      const activeRuleSet = allRuleSets().find((r) => r.id === ruleSetId);
      const model = generate(params, {
        catalog: CATALOG, wasteRules: WASTE, prices: PRICES, currency: 'EUR',
        ruleSet: activeRuleSet,
      });
      // Montaža nadstreška: ura na m² kritine (vodoravna projekcija).
      const roofAreaM2 = (length * depth) / 1e6;
      const quote = calculate(model.bom, { currency: 'EUR', vatPct, defaultMarginPct: marginPct, transportPerKm: 0.5 }, {
        labor: { hoursPerM2: 0.5, ratePerHour: laborRate },
        laborAreaM2: roofAreaM2,
        transportKm,
      });
      return { model, quote, activeRuleSet, error: null as string | null };
    } catch (e) {
      return { model: null, quote: null, activeRuleSet: undefined, error: e instanceof Error ? e.message : String(e) };
    }
  }, [length, depth, wallHeight, frontHeight, rafterSpacing, purlinSpacing, postSpacing, laborRate, transportKm, vatPct, marginPct, ruleSetId]);

  const drop = wallHeight - frontHeight;
  const slopePct = depth > 0 ? Math.round((drop / depth) * 1000) / 10 : 0;

  const handleProjectLoad = (p: MarkecProject) => {
          const i = p.inputs as NadstreshekInputs;
          setLength(i.length); setDepth(i.depth); setWallHeight(i.wallHeight);
          setFrontHeight(i.frontHeight); setRafterSpacing(i.rafterSpacing);
          setPurlinSpacing(i.purlinSpacing); setPostSpacing(i.postSpacing);
          setLaborRate(i.laborRate); setTransportKm(i.transportKm);
          setVatPct(i.vatPct); setMarginPct(i.marginPct);
          setRuleSetId(p.ruleSetId);
  };

  useEffect(() => {
    if (loadRequest !== undefined) handleProjectLoad(loadRequest.project);
  }, [loadRequest?.token]);

  return (
    <section className="panel">
      <h2>Kalkulator nadstreška <small>povezan s CAD jedrom</small></h2>
      <p className="muted">
        Nadstrešek (lean-to): stenska pritrdilna letev, špirovci po padcu, prečne letve
        in sprednji stebri. Jedro sam izračuna dolžine po naklonu (1 mm) ter kosovnico in ceno.
      </p>

      <ProjectBar
        kind="nadstreshek"
        ruleSetId={ruleSetId}
        inputs={{ length, depth, wallHeight, frontHeight, rafterSpacing, purlinSpacing, postSpacing, laborRate, transportKm, vatPct, marginPct } satisfies NadstreshekInputs}
        onLoad={handleProjectLoad}
      />
      <TemplateBar
        kind="nadstreshek"
        inputs={{ length, depth, wallHeight, frontHeight, rafterSpacing, purlinSpacing, postSpacing, laborRate, transportKm, vatPct, marginPct }}
        ruleSetId={ruleSetId}
        onLoad={handleProjectLoad}
      />

      <div className="grid">
        <Field label="Dolžina ob fasadi (mm)" value={length} onChange={setLength} min={500} max={15000} step={100} />
        <Field label="Globina od fasade (mm)" value={depth} onChange={setDepth} min={500} max={8000} step={100} />
        <Field label="Višina na steni (mm)" value={wallHeight} onChange={setWallHeight} min={500} max={6000} step={50} />
        <Field label="Višina sprednjega roba (mm)" value={frontHeight} onChange={setFrontHeight} min={500} max={6000} step={50} />
        <Field label="Razmik špirovcev (mm)" value={rafterSpacing} onChange={setRafterSpacing} min={300} max={1500} step={50} />
        <Field label="Razmik prečnih letev (mm)" value={purlinSpacing} onChange={setPurlinSpacing} min={300} max={1500} step={50} />
        <Field label="Razmik sprednjih stebrov (mm)" value={postSpacing} onChange={setPostSpacing} min={300} max={3000} step={50} />
        <Field label="Ura montaže (€)" value={laborRate} onChange={setLaborRate} min={0} max={200} />
        <Field label="Prevoz (km)" value={transportKm} onChange={setTransportKm} min={0} max={500} />
        <Field label="Marža (%)" value={marginPct} onChange={setMarginPct} min={0} max={100} />
        <Field label="DDV (%)" value={vatPct} onChange={setVatPct} min={0} max={100} />
      </div>

      <p className="muted small">
        Izpeljava: padec {drop} mm nad {depth} mm = padec {slopePct} % · špirovci po hipotenuzi (1 mm).
      </p>

      {model && (
        <Editor2D
          rects={buildNadstreshekTopViewRects(model.params, model.elements)}
          dimX={length}
          dimY={depth}
          labelX="Dolžina"
          labelY="Globina"
          minX={500}
          maxX={15000}
          minY={500}
          maxY={8000}
          groups={[
            { key: 'SUBSTRUCTURE', label: 'SUBSTRUCTURE', color: '#4cc38a' },
            { key: 'FENCE', label: 'STEBRI', color: 'rgba(242, 163, 60, 0.85)' },
            { key: 'FINISH', label: 'FINISH', color: '#d9b06a' },
          ]}
          onDimChange={(x, y) => { setLength(x); setDepth(y); }}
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
              <tr><th>Profil</th><th>Kosov</th><th>Skupaj (m)</th><th>Odpad</th></tr>
            </thead>
            <tbody>
              {model.bom.lines.map((l) => (
                <tr key={l.profileId}>
                  <td>{l.name}</td>
                  <td>{l.qty}</td>
                  <td>{l.totalMm ? (l.totalMm / 1000).toFixed(2) : '—'}</td>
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
            kind="nadstreshek"
            inputs={{ length, depth, wallHeight, frontHeight, rafterSpacing, purlinSpacing, postSpacing, laborRate, transportKm, vatPct, marginPct }}
            settings={{ laborRate, transportKm, transportPerKm: 0.5, hoursPerM2: 0.5, laborAreaM2: (length * depth) / 1e6 }} ruleSet={activeRuleSet} model={model} bom={model.bom} quote={quote} warnings={model.warnings} />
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
