import { useEffect, useMemo, useState } from 'react';
import type { StairsParams } from '@markec/types';
import { STAIRS_TARGET_RISER_MM } from '@markec/cad-kernel';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { generate, buildStairsElevationRects } from '@markec/cad-kernel';
import { calculate } from '@markec/calc-engine';
import { CATALOG, PRICES, WASTE, STAIRS, eur } from './demo-data';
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
import type { MarkecProject, StairsInputs } from './project';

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

interface StairsInputsState extends StairsInputs {}

export default function StairsEstimator({ loadRequest }: { loadRequest?: { project: MarkecProject; token: number } }) {
  const [totalRise, setTotalRise] = useState(STAIRS.totalRise);
  const [treadDepth, setTreadDepth] = useState(STAIRS.treadDepth);
  const [width, setWidth] = useState(STAIRS.width);
  const [laborRate, setLaborRate] = useState(35);
  const [transportKm, setTransportKm] = useState(12);
  const [vatPct, setVatPct] = useState(22);
  const [marginPct, setMarginPct] = useState(18);
  const [ruleSetId, setRuleSetId] = useState<string>('SI');

  const { model, quote, activeRuleSet, stepCount, riserHeight, error } = useMemo(() => {
    try {
      const params: StairsParams = {
        type: 'STAIRS',
        totalRise,
        treadDepth,
        width,
        stepProfileId: STAIRS.stepProfileId,
        stringerProfileId: STAIRS.stringerProfileId,
        fastenerProfileId: STAIRS.fastenerProfileId,
      };
      const activeRuleSet = allRuleSets().find((r) => r.id === ruleSetId);
      const model = generate(params, {
        catalog: CATALOG, wasteRules: WASTE, prices: PRICES, currency: 'EUR',
        ruleSet: activeRuleSet,
      });
      // Montaža stopnic: ura na m² stopnic (št. stopnic × globina × širina).
      const stairsAreaM2 = (totalRise / STAIRS_TARGET_RISER_MM) * treadDepth * width / 1e6;
      const quote = calculate(model.bom, { currency: 'EUR', vatPct, defaultMarginPct: marginPct, transportPerKm: 0.5 }, {
        labor: { hoursPerM2: 0.5, ratePerHour: laborRate },
        laborAreaM2: Math.max(1, stairsAreaM2),
        transportKm,
      });
      const stepCount = Math.max(1, Math.round(totalRise / STAIRS_TARGET_RISER_MM));
      const riserHeight = totalRise / stepCount;
      return { model, quote, activeRuleSet, stepCount, riserHeight, error: null as string | null };
    } catch (e) {
      return { model: null, quote: null, activeRuleSet: undefined, stepCount: 0, riserHeight: 0, error: e instanceof Error ? e.message : String(e) };
    }
  }, [totalRise, treadDepth, width, laborRate, transportKm, vatPct, marginPct, ruleSetId]);

  const stairsRects = useMemo(
    () => (model === null ? [] : buildStairsElevationRects(model.params, model.elements)),
    [model],
  );

  const handleProjectLoad = (p: MarkecProject) => {
          const i = p.inputs as StairsInputs;
          setTotalRise(i.totalRise); setWidth(i.width); setTreadDepth(i.treadDepth);
          setLaborRate(i.laborRate); setTransportKm(i.transportKm);
          setVatPct(i.vatPct); setMarginPct(i.marginPct);
          setRuleSetId(p.ruleSetId);
  };

  useEffect(() => {
    if (loadRequest !== undefined) handleProjectLoad(loadRequest.project);
  }, [loadRequest?.token]);

  return (
    <section className="panel">
      <h2>Kalkulator stopnic <small>povezan s CAD jedrom</small></h2>
      <p className="muted">
        Višinska razlika med tlemi — jedro sam izpelje število stopenj (ciljna višina stopnje 175 mm),
        razreže stranska nosilca po hipotenuzi in izračuna kosovnico ter ceno.
      </p>

      <ProjectBar
        kind="stopnice"
        ruleSetId={ruleSetId}
        inputs={{ totalRise, treadDepth, width, laborRate, transportKm, vatPct, marginPct } satisfies StairsInputs}
        onLoad={handleProjectLoad}
      />
      <TemplateBar
        kind="stopnice"
        inputs={{ totalRise, treadDepth, width, laborRate, transportKm, vatPct, marginPct }}
        ruleSetId={ruleSetId}
        onLoad={handleProjectLoad}
      />

      <div className="grid">
        <Field label="Višinska razlika (mm)" value={totalRise} onChange={setTotalRise} min={200} max={6000} step={10} />
        <Field label="Globina stopnice (mm)" value={treadDepth} onChange={setTreadDepth} min={150} max={500} step={10} />
        <Field label="Širina stopnic (mm)" value={width} onChange={setWidth} min={600} max={3000} step={50} />
        <Field label="Ura montaže (€)" value={laborRate} onChange={setLaborRate} min={0} max={200} />
        <Field label="Prevoz (km)" value={transportKm} onChange={setTransportKm} min={0} max={500} />
        <Field label="Marža (%)" value={marginPct} onChange={setMarginPct} min={0} max={100} />
        <Field label="DDV (%)" value={vatPct} onChange={setVatPct} min={0} max={100} />
      </div>

      {stepCount > 0 && (
        <p className="muted small">
          Izpeljava jedra: <strong>{stepCount} stopenj × {riserHeight.toFixed(1)} mm višine</strong>
          {' '}· globina {treadDepth} mm · udobje (2·višina + globina = {(2 * riserHeight + treadDepth).toFixed(0)} mm, cilj 600–650 mm)
        </p>
      )}

      {model && (
        <Editor2D
          rects={stairsRects}
          dimX={Math.max(1, ...stairsRects.map((r) => r.x + r.w))}
          editableX={false}
          dimY={totalRise}
          labelX="Razpon"
          labelY="Višinska razlika"
          minX={0}
          maxX={30000}
          minY={200}
          maxY={6000}
          flipY
          groupBy="kind"
          groups={[
            { key: 'STRINGER', label: 'STRINGER', color: '#4cc38a' },
            { key: 'STEP_TREAD', label: 'STEP_TREAD', color: 'rgba(242, 163, 60, 0.88)' },
          ]}
          onDimChange={(_x, y) => setTotalRise(y)}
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
            kind="stopnice"
            inputs={{ totalRise, treadDepth, width, laborRate, transportKm, vatPct, marginPct }}
            settings={{ laborRate, transportKm, transportPerKm: 0.5, hoursPerM2: 0.5, laborAreaM2: Math.max(1, (totalRise / STAIRS_TARGET_RISER_MM) * treadDepth * width / 1e6) }} ruleSet={activeRuleSet} model={model} bom={model.bom} quote={quote} warnings={model.warnings} />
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
