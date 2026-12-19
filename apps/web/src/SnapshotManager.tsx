// D6: pregled zamrznjenih kalkulacij — zgodovinski dokumenti so nespremenljivi.
// Snapshoti nastanejo v estimatorjih (gumb »Zamrzni kalkulacijo«), tukaj se
// pregledajo, izvozijo kot JSON in izbrišejo.

import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { eur } from './demo-data';
import { deleteSnapshot, isValidSnapshot, listSnapshots, saveSnapshot } from './snapshotStore';
import type { CalcSnapshot, SnapshotKind } from './snapshotStore';

const KIND_LABEL: Record<SnapshotKind, string> = {
  terasa: 'Terasa',
  ograja: 'Ograja',
  stopnice: 'Stopnice',
  fasada: 'Fasada',
  balkon: 'Balkon',
  nadstreshek: 'Nadstrešek',
};

function fmtWhen(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('sl-SI');
}

function exportSnapshot(s: CalcSnapshot): void {
  const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'markec-snapshot-' + s.id.toLowerCase() + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function SnapCard(props: { s: CalcSnapshot; open: boolean; onToggle: () => void; onDelete: () => void; onCustomerView?: () => void }) {
  const s = props.s;
  const approved = s.ruleSet !== null && s.ruleSet.approvedBy !== undefined && s.ruleSet.approvedBy !== '';
  return (
    <div className="snap-card">
      <div className="snap-head">
        <strong>{s.label}</strong>
        <span className="snap-kind">{KIND_LABEL[s.kind]}</span>
        {s.ruleSet !== null ? (
          <span className={'rs-badge ' + (approved ? 'ok' : 'warn')}>
            {s.ruleSet.id} v{s.ruleSet.version} · {approved ? 'potrjen' : 'NEPOTRJEN'}
          </span>
        ) : (
          <span className="muted small">brez rule_set</span>
        )}
        <span className="muted small">{fmtWhen(s.createdAt)}</span>
        <span className="snap-gross">{s.quote.gross.toFixed(2)} {s.quote.currency}</span>
      </div>
      {props.open && (
        <div className="snap-detail">
          <h4>Ponudba (zamrznjena)</h4>
          <dl className="quote">
            <div><dt>Material</dt><dd>{eur(s.quote.materialCost)}</dd></div>
            <div><dt>Delo ({s.quote.laborHours} h)</dt><dd>{eur(s.quote.installCost)}</dd></div>
            <div><dt>Prevoz</dt><dd>{eur(s.quote.transport)}</dd></div>
            <div><dt>Marža ({s.quote.marginPct} %)</dt><dd>{eur(s.quote.marginAmount)}</dd></div>
            <div className="strong"><dt>Neto</dt><dd>{eur(s.quote.net)}</dd></div>
            <div><dt>DDV ({s.quote.vatPct} %)</dt><dd>{eur(s.quote.vat)}</dd></div>
            <div className="total"><dt>Skupaj z DDV</dt><dd>{eur(s.quote.gross)}</dd></div>
          </dl>
          <h4>Kosovnica</h4>
          <table>
            <thead>
              <tr><th>Profil</th><th>Kosov</th><th>Skupaj (m)</th><th>Odpad</th></tr>
            </thead>
            <tbody>
              {s.bom.lines.map((l) => (
                <tr key={l.profileId}>
                  <td>{l.name}</td>
                  <td>{l.qty}</td>
                  <td>{(l.totalMm / 1000).toFixed(2)}</td>
                  <td>{l.wastePct ? l.wastePct + ' %' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {s.warnings.length > 0 && (
            <ul className="warnings">
              {s.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
          {s.ruleSet !== null && (
            <div className="muted small">Rule set ob izračunu: {s.ruleSet.id} — {s.ruleSet.name} · v{s.ruleSet.version} · vir: {s.ruleSet.source}</div>
          )}
          <div className="muted small">
            Delovne nastavitve ob izračunu:{' '}
            {Object.keys(s.settings).map((k) => k + '=' + s.settings[k]).join(' · ')}
          </div>
          <div className="disclaimer"><strong>Omejitev sistema:</strong> {STATIC_ASSESSMENT_DISCLAIMER}</div>
        </div>
      )}
      <div className="rs-actions">
        <button onClick={props.onToggle}>{props.open ? 'Zapri' : 'Ogled'}</button>
        <button onClick={() => exportSnapshot(s)}>Izvozi JSON</button>
        {props.onCustomerView !== undefined && <button onClick={props.onCustomerView}>Pogled stranke</button>}
        <button className="danger" onClick={props.onDelete}>Izbriši</button>
      </div>
    </div>
  );
}

export default function SnapshotManager(props: { onCustomerView?: (id: string) => void }) {
  const [snapCount, setSnapCount] = useState<number>(listSnapshots().length);
  const [openId, setOpenId] = useState('');
  const [msg, setMsg] = useState('');
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const snaps = useMemo(() => listSnapshots(), [snapCount]);

  function refresh(): void {
    setSnapCount(listSnapshots().length);
  }

  function handleDelete(s: CalcSnapshot): void {
    if (window.confirm('Izbrišem snapshot »' + s.id + '«?')) {
      deleteSnapshot(s.id);
      refresh();
      setMsg('Snapshot »' + s.id + '« je izbrisan.');
    }
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files !== null && e.target.files.length > 0 ? e.target.files[0] : null;
    if (file === null) return;
    file.text().then((txt) => {
      try {
        const parsed: unknown = JSON.parse(txt);
        if (!isValidSnapshot(parsed)) {
          setImportError('Datoteka ni veljaven snapshot (potrebni so id, kind, inputs, settings, ruleSet, bom, quote in warnings).');
          return;
        }
        saveSnapshot(parsed);
        refresh();
        setImportError('');
        setMsg('Snapshot »' + parsed.id + '« uvožen.');
      } catch {
        setImportError('Datoteke ni bilo mogoče prebrati kot JSON.');
      }
    });
    e.target.value = '';
  }

  return (
    <section className="panel">
      <h2>Zamrznjene kalkulacije (snapshoti)</h2>
      <p className="muted">
        Vsak snapshot je zgodovinski dokument: cene, pravila odpada, rule_set in nastavitve so
        zamrznjeni ob izračunu — kasnejše spremembe pravil ali cennika ne spreminjajo shranjenih ponudb.
        Snapshot nastane v estimatorju z gumbom »Zamrzni kalkulacijo«.
      </p>
      <div className="rs-actions">
        <button onClick={() => fileRef.current !== null && fileRef.current.click()}>Uvozi JSON</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={handleImportFile}
        />
      </div>
      {msg !== '' && <p className="ok-msg">{msg}</p>}
      {importError !== '' && <p className="warn-msg">{importError}</p>}
      {snaps.length === 0 && (
        <p className="muted">Ni še zamrznjenih kalkulacij. Odpri estimator (npr. terasa) in klikni »Zamrzni kalkulacijo«.</p>
      )}
      {snaps.map((s) => (
        <SnapCard
          key={s.id}
          s={s}
          open={openId === s.id}
          onToggle={() => setOpenId(openId === s.id ? '' : s.id)}
          onDelete={() => handleDelete(s)}
          onCustomerView={() => props.onCustomerView !== undefined && props.onCustomerView(s.id)}
        />
      ))}
    </section>
  );
}
