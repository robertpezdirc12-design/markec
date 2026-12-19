// D5: Upravljanje rule_set — sistemski seti (samo branje) + seti po meri
// (localStorage). Uvozi/izvozi JSON 1:1 s tipom RuleSet, zato je migracija na
// bazo zamenjava skladišča, ne sheme.

import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { ConstructionRule, RuleSet } from '@markec/types';
import {
  allRuleSets,
  systemRuleSets,
  listUserRuleSets,
  saveRuleSet,
  deleteRuleSet,
  isSystemRuleSetId,
  isValidRuleSet,
  RULE_KIND_OPTIONS,
} from './ruleSetStore';

interface RuleDraft {
  kind: ConstructionRule['kind'];
  limitMm: string;
  description: string;
  severity: 'INFO' | 'WARNING';
}

interface FormState {
  id: string;
  name: string;
  source: string;
  version: string;
  validFrom: string;
  approvedBy: string;
  notes: string;
  rules: RuleDraft[];
}

const EMPTY_RULE: RuleDraft = {
  kind: 'MAX_JOIST_SPACING',
  limitMm: '400',
  description: '',
  severity: 'WARNING',
};

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function newForm(): FormState {
  return {
    id: '',
    name: '',
    source: '',
    version: '1.0',
    validFrom: todayStr(),
    approvedBy: '',
    notes: '',
    rules: [{ ...EMPTY_RULE }],
  };
}

function toForm(rs: RuleSet): FormState {
  return {
    id: rs.id,
    name: rs.name,
    source: rs.source,
    version: rs.version,
    validFrom: rs.validFrom,
    approvedBy: rs.approvedBy === undefined ? '' : rs.approvedBy,
    notes: (rs.manufacturerNotes === undefined ? [] : rs.manufacturerNotes).join('\n'),
    rules: rs.rules.map((r) => ({
      kind: r.kind,
      limitMm: r.limitMm === undefined ? '' : String(r.limitMm),
      description: r.description,
      severity: r.severity,
    })),
  };
}

/** Preproga ISO-datumsko preverjanje brez regexov (LLLL-MM-DD). */
function isIsoDate(s: string): boolean {
  const p = s.split('-');
  if (p.length !== 3) return false;
  if (p[0].length !== 4 || p[1].length !== 2 || p[2].length !== 2) return false;
  const y = Number(p[0]);
  const m = Number(p[1]);
  const d = Number(p[2]);
  return Number.isFinite(y) && m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

function exportSet(rs: RuleSet): void {
  const blob = new Blob([JSON.stringify(rs, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'markec-ruleset-' + rs.id.toLowerCase() + '-v' + rs.version + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function SetCard(props: {
  rs: RuleSet;
  onEdit?: () => void;
  onExport: (rs: RuleSet) => void;
  onDelete?: () => void;
}) {
  const rs = props.rs;
  const approved = rs.approvedBy !== undefined && rs.approvedBy !== '';
  return (
    <div className="rs-card">
      <div className="rs-head">
        <strong>{rs.id} — {rs.name}</strong>
        <span className={'rs-badge ' + (approved ? 'ok' : 'warn')}>
          {approved ? 'Potrdil: ' + rs.approvedBy : 'NEPOTRJEN'}
        </span>
        <span className="muted">v{rs.version} · velja od {rs.validFrom}</span>
      </div>
      <p className="muted">Vir: {rs.source}</p>
      <ul className="rs-rules">
        {rs.rules.map((r) => (
          <li key={r.id} className="rs-rule">
            <span className="rs-kind">{r.kind}</span>
            {r.limitMm !== undefined && <span> · {r.limitMm} mm</span>}
            <span className="rs-rule-row"> — {r.description} [{r.severity}]</span>
          </li>
        ))}
      </ul>
      <div className="rs-actions">
        {props.onEdit !== undefined && <button onClick={props.onEdit}>Uredi</button>}
        <button onClick={() => props.onExport(rs)}>Izvozi JSON</button>
        {props.onDelete !== undefined && (
          <button className="danger" onClick={props.onDelete}>Izbriši</button>
        )}
      </div>
    </div>
  );
}

export default function RuleSetManager() {
  const [form, setForm] = useState<FormState | null>(null);
  const [editing, setEditing] = useState(false);
  const [userCount, setUserCount] = useState<number>(listUserRuleSets().length);
  const [msg, setMsg] = useState('');
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const system = systemRuleSets();
  const user = useMemo(() => listUserRuleSets(), [userCount]);
  const all = useMemo(() => allRuleSets(), [userCount]);

  function refresh(): void {
    setUserCount(listUserRuleSets().length);
  }

  function handleSave(rs: RuleSet): void {
    saveRuleSet(rs);
    refresh();
    setForm(null);
    setMsg('Set »' + rs.id + '« v' + rs.version + ' je shranjen. Estimatorji zdaj vidijo sistemske in sete po meri.');
  }

  function handleDelete(rs: RuleSet): void {
    if (window.confirm('Izbrišem set »' + rs.id + '«?')) {
      deleteRuleSet(rs.id);
      refresh();
      setMsg('Set »' + rs.id + '« je izbrisan.');
    }
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files !== null && e.target.files.length > 0 ? e.target.files[0] : null;
    if (file === null) return;
    file.text().then((txt) => {
      try {
        const parsed: unknown = JSON.parse(txt);
        if (!isValidRuleSet(parsed)) {
          setImportError('Datoteka ni veljaven rule_set (potrebni so id, name, source, version, validFrom in rules).');
          return;
        }
        if (isSystemRuleSetId(parsed.id)) {
          setImportError('Id »' + parsed.id + '« pripada sistemskemu setu in se ne sme prekriti.');
          return;
        }
        saveRuleSet(parsed);
        refresh();
        setImportError('');
        setMsg('Set »' + parsed.id + '« uvožen.');
      } catch {
        setImportError('Datoteke ni bilo mogoče prebrati kot JSON.');
      }
    });
    e.target.value = '';
  }

  return (
    <div className="rs-wrap">
      <div className="rs-topbar">
        <h2>Rule set — konstrukcijska pravila</h2>
        <div className="rs-actions">
          <button onClick={() => { setEditing(false); setForm(newForm()); }}>+ Nov set</button>
          <button onClick={() => fileRef.current !== null && fileRef.current.click()}>Uvozi JSON</button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      </div>
      <p className="muted">
        Na voljo je {all.length} setov ({system.length} sistemskih, {user.length} po meri). Sistemski seti so samo
        za branje; uvoženi ali ročno ustvarjeni seti se shranijo lokalno in so takoj vidni v vseh estimatorjih.
      </p>
      {msg !== '' && <p className="ok-msg">{msg}</p>}
      {importError !== '' && <p className="warn-msg">{importError}</p>}
      {form !== null ? (
        <SetForm initial={form} editing={editing} onCancel={() => setForm(null)} onSubmit={handleSave} />
      ) : (
        <>
          <h3>Sistemski seti (samo branje)</h3>
          {system.map((rs) => (
            <SetCard key={rs.id} rs={rs} onExport={exportSet} />
          ))}
          <h3>Seti po meri ({user.length})</h3>
          {user.length === 0 && (
            <p className="muted">Ni še shranjenih setov po meri. Ustvari novega ali uvozi JSON.</p>
          )}
          {user.map((rs) => (
            <SetCard
              key={rs.id}
              rs={rs}
              onEdit={() => { setEditing(true); setForm(toForm(rs)); }}
              onExport={exportSet}
              onDelete={() => handleDelete(rs)}
            />
          ))}
        </>
      )}
    </div>
  );
}

function SetForm(props: {
  initial: FormState;
  editing: boolean;
  onCancel: () => void;
  onSubmit: (rs: RuleSet) => void;
}) {
  const [st, setSt] = useState<FormState>(props.initial);
  const [errors, setErrors] = useState<string[]>([]);

  function update(patch: Partial<FormState>): void {
    setSt({ ...st, ...patch });
  }

  function updateRule(i: number, patch: Partial<RuleDraft>): void {
    setSt({ ...st, rules: st.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  }

  function addRule(): void {
    setSt({ ...st, rules: [...st.rules, { ...EMPTY_RULE }] });
  }

  function removeRule(i: number): void {
    setSt({ ...st, rules: st.rules.filter((_, j) => j !== i) });
  }

  function submit(): void {
    const errs: string[] = [];
    const id = st.id.trim().toUpperCase();
    if (id === '') {
      errs.push('Id je obvezen.');
    } else if (id.length > 8) {
      errs.push('Id je lahko največ 8 znakov.');
    } else if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(id)) {
      errs.push('Id: samo A-Z, 0-9, podcrtaj in pomisljaj.');
    } else if (!props.editing && isSystemRuleSetId(id)) {
      errs.push('Id že pripada sistemskemu setu.');
    }
    if (st.name.trim() === '') errs.push('Ime je obvezno.');
    if (st.source.trim() === '') errs.push('Vir je obvezen (standard, dokument, proizvajalec).');
    if (st.version.trim() === '') errs.push('Različica je obvezna.');
    if (!isIsoDate(st.validFrom)) errs.push('Velja od mora biti ISO datum (LLLL-MM-DD).');
    if (st.rules.length === 0) errs.push('Set mora imeti vsaj eno pravilo.');
    st.rules.forEach((r, i) => {
      const opt = RULE_KIND_OPTIONS.find((o) => o.kind === r.kind);
      if (r.description.trim() === '') errs.push('Pravilo ' + (i + 1) + ': opis je obvezen.');
      if (opt !== undefined && opt.needsLimit) {
        const n = Number(r.limitMm);
        if (r.limitMm.trim() === '' || !Number.isFinite(n) || n <= 0) {
          errs.push('Pravilo ' + (i + 1) + ': meja mora biti pozitivno število (mm).');
        }
      }
    });
    setErrors(errs);
    if (errs.length > 0) return;
    const rules: ConstructionRule[] = st.rules.map((r, i) => {
      const opt = RULE_KIND_OPTIONS.find((o) => o.kind === r.kind);
      const rule: ConstructionRule = {
        id: id + '-R' + (i + 1),
        kind: r.kind,
        description: r.description.trim(),
        severity: r.severity,
      };
      if (opt !== undefined && opt.needsLimit) rule.limitMm = Number(r.limitMm);
      return rule;
    });
    const rs: RuleSet = {
      id: id,
      name: st.name.trim(),
      source: st.source.trim(),
      version: st.version.trim(),
      validFrom: st.validFrom,
      rules: rules,
    };
    if (st.approvedBy.trim() !== '') rs.approvedBy = st.approvedBy.trim();
    const notesLines = st.notes.split('\n').map((x) => x.trim()).filter((x) => x !== '');
    if (notesLines.length > 0) rs.manufacturerNotes = notesLines;
    props.onSubmit(rs);
  }

  return (
    <div className="rs-form">
      <h3>{props.editing ? 'Urejanje seta ' + st.id : 'Nov set pravil'}</h3>
      {errors.length > 0 && (
        <ul className="warn-msg">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      <div className="rs-grid">
        <label>
          Id (največ 8 znakov)
          <input
            value={st.id}
            maxLength={8}
            disabled={props.editing}
            onChange={(e) => update({ id: e.target.value.toUpperCase() })}
          />
        </label>
        <label>
          Ime
          <input value={st.name} onChange={(e) => update({ name: e.target.value })} />
        </label>
        <label>
          Vir
          <input value={st.source} onChange={(e) => update({ source: e.target.value })} />
        </label>
        <label>
          Različica
          <input value={st.version} onChange={(e) => update({ version: e.target.value })} />
        </label>
        <label>
          Velja od (LLLL-MM-DD)
          <input value={st.validFrom} onChange={(e) => update({ validFrom: e.target.value })} />
        </label>
        <label>
          Potrdil (prazno = NEPOTRJEN)
          <input value={st.approvedBy} onChange={(e) => update({ approvedBy: e.target.value })} />
        </label>
      </div>
      <label className="rs-notes">
        Navodila proizvajalca (vsaka vrstica je zabeležka)
        <textarea value={st.notes} rows={3} onChange={(e) => update({ notes: e.target.value })} />
      </label>
      <h4>Pravila</h4>
      {st.rules.map((r, i) => {
        const opt = RULE_KIND_OPTIONS.find((o) => o.kind === r.kind);
        const needsLimit = opt !== undefined ? opt.needsLimit : false;
        return (
          <div key={i} className="rs-rule-edit">
            <select
              value={r.kind}
              onChange={(e) => updateRule(i, { kind: e.target.value as ConstructionRule['kind'] })}
            >
              {RULE_KIND_OPTIONS.map((o) => (
                <option key={o.kind} value={o.kind}>{o.label}</option>
              ))}
            </select>
            {needsLimit && (
              <input
                type="number"
                min={1}
                value={r.limitMm}
                placeholder="meja (mm)"
                onChange={(e) => updateRule(i, { limitMm: e.target.value })}
              />
            )}
            <input
              value={r.description}
              placeholder="opis pravila (navaja se v opozorilih)"
              onChange={(e) => updateRule(i, { description: e.target.value })}
            />
            <select
              value={r.severity}
              onChange={(e) => updateRule(i, { severity: e.target.value as ConstructionRule['severity'] })}
            >
              <option value="WARNING">WARNING</option>
              <option value="INFO">INFO</option>
            </select>
            <button className="danger" onClick={() => removeRule(i)}>Odstrani</button>
          </div>
        );
      })}
      <div className="rs-form-actions">
        <button onClick={addRule}>+ Pravilo</button>
        <button onClick={submit}>Shrani set</button>
        <button onClick={props.onCancel}>Prekliči</button>
      </div>
    </div>
  );
}
