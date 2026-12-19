// Hitri zagon: 4 vodeni koraki za nove uporabnike. Ne nadomešča strokovnega
// vmesnika — samo pripravi veljavno MarkecProject in ga prek obstoječe poti
// (loadRequest) naloži v pravi estimator.

import { useState } from 'react';
import type { MarkecProject } from './project';
import { allRuleSets } from './ruleSetStore';
import { systemTemplates } from './templateStore';

type Kind = MarkecProject['kind'];

interface DimField {
  key: string;
  label: string;
  min: number;
  max: number;
}

const KINDS: Array<{ kind: Kind; label: string; dims: DimField[] }> = [
  { kind: 'terasa', label: 'Terasa', dims: [
    { key: 'length', label: 'Dolžina (mm)', min: 500, max: 30000 },
    { key: 'width', label: 'Širina (mm)', min: 500, max: 10000 },
  ] },
  { kind: 'ograja', label: 'Ograja', dims: [
    { key: 'length', label: 'Dolžina (mm)', min: 500, max: 50000 },
    { key: 'height', label: 'Višina (mm)', min: 400, max: 2500 },
  ] },
  { kind: 'stopnice', label: 'Stopnice', dims: [
    { key: 'totalRise', label: 'Višinska razlika (mm)', min: 200, max: 6000 },
    { key: 'width', label: 'Širina stopnic (mm)', min: 600, max: 3000 },
  ] },
  { kind: 'fasada', label: 'Fasada', dims: [
    { key: 'length', label: 'Širina fasade (mm)', min: 500, max: 30000 },
    { key: 'height', label: 'Višina fasade (mm)', min: 500, max: 12000 },
  ] },
  { kind: 'balkon', label: 'Balkon', dims: [
    { key: 'length', label: 'Dolžina ob fasadi (mm)', min: 500, max: 12000 },
    { key: 'width', label: 'Globina od fasade (mm)', min: 500, max: 6000 },
  ] },
  { kind: 'nadstreshek', label: 'Nadstrešek', dims: [
    { key: 'length', label: 'Dolžina ob fasadi (mm)', min: 500, max: 15000 },
    { key: 'depth', label: 'Globina od fasade (mm)', min: 500, max: 8000 },
  ] },
];

function baseInputs(kind: Kind): Record<string, unknown> {
  const t = systemTemplates(kind)[0];
  return t === undefined ? {} : { ...t.inputs };
}

export default function QuickStart(props: { onStart: (p: MarkecProject) => void }) {
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<Kind>('terasa');
  const [dims, setDims] = useState<Record<string, number>>(() => {
    const b = baseInputs('terasa');
    return { length: Number(b.length), width: Number(b.width) };
  });
  const [ruleSetId, setRuleSetId] = useState<string>('SI');
  const [error, setError] = useState('');

  const current = KINDS.find((k) => k.kind === kind) ?? KINDS[0];

  function chooseKind(next: Kind): void {
    const b = baseInputs(next);
    const def = KINDS.find((k) => k.kind === next) ?? KINDS[0];
    const nextDims: Record<string, number> = {};
    for (const f of def.dims) nextDims[f.key] = Number(b[f.key]);
    setKind(next);
    setDims(nextDims);
    const t = systemTemplates(next)[0];
    setRuleSetId(t === undefined ? '' : t.ruleSetId);
    setError('');
  }

  function next(): void {
    if (step === 1) {
      for (const f of current.dims) {
        const v = Number(dims[f.key]);
        if (!Number.isFinite(v) || v < f.min || v > f.max) {
          setError(f.label + ': vrednost med ' + f.min + ' in ' + f.max + ' mm.');
          return;
        }
      }
    }
    setError('');
    setStep((s) => Math.min(3, s + 1));
  }

  function start(): void {
    const inputs = { ...baseInputs(kind), ...dims };
    const p: MarkecProject = {
      id: 'QS-' + Date.now().toString(36),
      kind: kind,
      name: 'Hitri zagon — ' + current.label,
      ruleSetId: ruleSetId,
      inputs: inputs as unknown as MarkecProject['inputs'],
      savedAt: new Date().toISOString(),
    };
    props.onStart(p);
  }

  return (
    <section className="qs-wrap">
      <div className="qs-steps">
        {['Tip', 'Mere', 'Pravila', 'Pregled'].map((label, i) => (
          <span key={label} className={'qs-step ' + (i === step ? 'on' : i < step ? 'done' : '')}>
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {step === 0 && (
        <div className="qs-body">
          <h3>Kaj gradimo?</h3>
          <div className="qs-grid">
            {KINDS.map((k) => (
              <button
                key={k.kind}
                className={'qs-kind ' + (kind === k.kind ? 'on' : '')}
                onClick={() => chooseKind(k.kind)}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="qs-body">
          <h3>Osnovne mere — {current.label}</h3>
          <div className="qs-grid">
            {current.dims.map((f) => (
              <label key={f.key}>
                <span>{f.label}</span>
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  value={dims[f.key] ?? 0}
                  onChange={(e) => setDims({ ...dims, [f.key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <p className="muted small">Ostale parametre (deske, nosilci, višine ograj) prevzamemo iz sistemske predloge — vse lahko kasneje spremenite v strokovnem načinu.</p>
        </div>
      )}

      {step === 2 && (
        <div className="qs-body">
          <h3>Konstrukcijska pravila</h3>
          <label className="qs-field">
            <span>Rule set</span>
            <select value={ruleSetId} onChange={(e) => setRuleSetId(e.target.value)}>
              <option value="">— brez seta (samo hevristike) —</option>
              {allRuleSets().map((r) => (
                <option key={r.id} value={r.id}>{r.name} · v{r.version}</option>
              ))}
            </select>
          </label>
          <p className="muted small">Cene, DDV, marža in delo ostanejo pri privzetih vrednostih (35 €/h, 22 % DDV, 18 % marža) — nastavljivi v estimatorju.</p>
        </div>
      )}

      {step === 3 && (
        <div className="qs-body">
          <h3>Pregled</h3>
          <dl className="quote">
            <div><dt>Tip</dt><dd>{current.label}</dd></div>
            {current.dims.map((f) => (
              <div key={f.key}><dt>{f.label}</dt><dd>{dims[f.key]} mm</dd></div>
            ))}
            <div><dt>Rule set</dt><dd>{ruleSetId || 'brez'}</dd></div>
          </dl>
          <p className="muted small">Zagon odpre ustrezen estimator z naloženimi parametri. Nič se ne izgubi — vse je urejljivo.</p>
        </div>
      )}

      {error !== '' && <p className="warn-msg small">{error}</p>}
      <div className="qs-actions">
        <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Nazaj</button>
        {step < 3
          ? <button onClick={next}>Naprej</button>
          : <button onClick={start}>Zaženi v CAD Studio</button>}
      </div>
    </section>
  );
}
