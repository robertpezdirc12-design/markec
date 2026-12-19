// A7: predloge konstrukcij — zaženi iz predloge (sistemske + uporabniške) ali
// shrani trenutne parametre kot novo predlogo. Nalaganje gre skozi isti onLoad
// kot pri projektih, zato se vse mere in rule_set naložijo enako.

import { useState } from 'react';
import type { MarkecProject } from './project';
import {
  deleteTemplate, isSystemTemplateId, saveTemplate, systemTemplates, userTemplates,
} from './templateStore';
import type { ConstructionTemplate } from './templateStore';

export default function TemplateBar(props: {
  kind: MarkecProject['kind'];
  inputs: Record<string, unknown>;
  ruleSetId: string;
  onLoad: (p: MarkecProject) => void;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');

  const system = systemTemplates(props.kind);
  const user = userTemplates(props.kind);
  const all = [...system, ...user];
  const selected = all.find((t) => t.id === selectedId);

  function apply(): void {
    if (selected === undefined) return;
    const p: MarkecProject = {
      id: selected.id,
      kind: props.kind,
      name: selected.name,
      ruleSetId: selected.ruleSetId,
      inputs: selected.inputs as unknown as MarkecProject['inputs'],
      savedAt: new Date().toISOString(),
    };
    props.onLoad(p);
    setMsg('Predloga »' + selected.name + '« naložena — parametri so urejljivi.');
  }

  function save(): void {
    const label = name.trim() !== '' ? name.trim() : props.kind + ' — ' + new Date().toLocaleDateString('sl-SI');
    const t: ConstructionTemplate = {
      id: 'U-' + Date.now().toString(36),
      name: label,
      kind: props.kind,
      description: 'Shranjeno iz trenutnih parametrov kalkulatorja.',
      inputs: JSON.parse(JSON.stringify(props.inputs)) as Record<string, unknown>,
      ruleSetId: props.ruleSetId,
      createdAt: new Date().toISOString(),
    };
    saveTemplate(t);
    setSelectedId(t.id);
    setName('');
    setTick((v) => v + 1);
    setMsg('Predloga »' + label + '« shranjena med uporabniške.');
  }

  function remove(): void {
    if (selected === undefined || isSystemTemplateId(selected.id)) return;
    if (window.confirm('Izbrišem predlogo »' + selected.name + '«?')) {
      deleteTemplate(selected.id);
      setSelectedId('');
      setTick((v) => v + 1);
      setMsg('Predloga izbrisana.');
    }
  }

  // tick je namerno v odvisnosti: osveži seznam po shranjevanju/brisanju.
  void tick;

  return (
    <div className="tpl-bar">
      <label>
        <span>Predloga konstrukcije</span>
        <select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setMsg(''); }}>
          <option value="">— izberi predlogo —</option>
          <optgroup label="Sistemske">
            {system.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </optgroup>
          {user.length > 0 && (
            <optgroup label="Moje predloge">
              {user.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      <button onClick={apply} disabled={selected === undefined}>Uporabi</button>
      <input
        value={name}
        placeholder="Ime nove predloge"
        onChange={(e) => setName(e.target.value)}
      />
      <button onClick={save}>Shrani parametre</button>
      {selected !== undefined && !isSystemTemplateId(selected.id) && (
        <button className="proj-danger" onClick={remove}>Izbriši</button>
      )}
      {msg !== '' && <span className="ok-msg small">{msg}</span>}
      {selected !== undefined && <span className="muted small">{selected.description}</span>}
    </div>
  );
}
