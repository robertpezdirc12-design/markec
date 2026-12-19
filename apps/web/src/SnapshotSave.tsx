// D6: gumb »Zamrzni kalkulacijo« v vsakem estimatorju — shrani trajen snapshot
// (cene + pravila odpada + rule_set + DDV/marža/valuta/delo + kosovnica + ponudba).

import { useState } from 'react';
import type { BOM, GeneratedModel, Quote, RuleSet } from '@markec/types';
import { frozenCopy, saveSnapshot } from './snapshotStore';
import type { CalcSnapshot, SnapshotKind } from './snapshotStore';

const KIND_LABEL: Record<SnapshotKind, string> = {
  terasa: 'Terasa',
  ograja: 'Ograja',
  stopnice: 'Stopnice',
  fasada: 'Fasada',
  balkon: 'Balkon',
  nadstreshek: 'Nadstrešek',
};

export default function SnapshotSave(props: {
  kind: SnapshotKind;
  inputs: Record<string, unknown>;
  settings: Record<string, number>;
  ruleSet: RuleSet | null | undefined;
  bom: BOM;
  quote: Quote;
  warnings: string[];
  model: GeneratedModel;
}) {
  const [label, setLabel] = useState('');
  const [savedId, setSavedId] = useState('');
  const [error, setError] = useState('');

  function freeze(): void {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const snap: CalcSnapshot = {
      id: 'SNAP-' + stamp + '-' + Math.floor(Math.random() * 900 + 100),
      createdAt: now.toISOString(),
      kind: props.kind,
      label:
        label.trim() !== ''
          ? label.trim()
          : KIND_LABEL[props.kind] + ' — ' + now.toLocaleDateString('sl-SI'),
      inputs: frozenCopy(props.inputs),
      settings: frozenCopy(props.settings),
      ruleSet: props.ruleSet ? frozenCopy(props.ruleSet) : null,
      bom: frozenCopy(props.bom),
      quote: frozenCopy(props.quote),
      warnings: props.warnings.slice(),
      model: frozenCopy({ params: props.model.params, elements: props.model.elements }),
    };
    try {
      saveSnapshot(snap);
      setSavedId(snap.id);
      setError('');
      setLabel('');
    } catch {
      setSavedId('');
      setError('Shranjevanje ni uspelo (poln localStorage?).');
    }
  }

  return (
    <div className="snap-save">
      <h3>Zamrzni kalkulacijo (snapshot)</h3>
      <p className="muted small">
        Shrani trenutno kalkulacijo kot zgodovinski dokument: cene, pravila odpada, rule_set
        ({props.ruleSet ? props.ruleSet.id + ' v' + props.ruleSet.version : 'brez seta'}) in nastavitve
        se zamrznejo — kasnejše spremembe ne vplivajo na shranjeno ponudbo.
      </p>
      <div className="snap-save-row">
        <input
          value={label}
          placeholder="Oznaka (npr. Ponudba 2026-001 — Terasa Kranj)"
          onChange={(e) => setLabel(e.target.value)}
        />
        <button onClick={freeze}>Zamrzni kalkulacijo</button>
      </div>
      {savedId !== '' && (
        <p className="ok-msg small">
          Shranjeno: {savedId} — pregled v zavihku »Snapshoti«.
        </p>
      )}
      {error !== '' && <p className="warn-msg small">{error}</p>}
    </div>
  );
}
