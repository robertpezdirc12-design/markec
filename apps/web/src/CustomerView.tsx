// Pogled stranke: bralna, deljiva predstavitev zamrznjene kalkulacije.
// Brez urejanja — vse vrednosti prihajajo iz snapshota, zato je prikaz
// identičen ne glede na kasnejše spremembe cen ali pravil.

import { useEffect, useState } from 'react';
import type { GeneratedModel } from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';
import { eur } from './demo-data';
import { listSnapshots } from './snapshotStore';
import type { CalcSnapshot } from './snapshotStore';
import Model3DView from './Model3DView';

const KIND_LABEL: Record<CalcSnapshot['kind'], string> = {
  terasa: 'Terasa', ograja: 'Ograja', stopnice: 'Stopnice',
  fasada: 'Fasada', balkon: 'Balkon', nadstreshek: 'Nadstrešek',
};

function toModel(s: CalcSnapshot): GeneratedModel | null {
  if (s.model === undefined) return null;
  return {
    params: s.model.params,
    elements: s.model.elements,
    bom: s.bom,
    warnings: s.warnings,
    disclaimers: [STATIC_ASSESSMENT_DISCLAIMER],
  };
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('sl-SI');
}

export default function CustomerView(props: { initialId?: string }) {
  const [openId, setOpenId] = useState(props.initialId ?? '');
  const [tick, setTick] = useState(0);
  const [copied, setCopied] = useState('');
  void tick;
  const snaps = listSnapshots();
  const selected = snaps.find((s) => s.id === openId);

  useEffect(() => {
    const h = window.location.hash;
    if (h.startsWith('#offer=')) setOpenId(decodeURIComponent(h.slice(7)));
  }, []);

  function open(id: string): void {
    setOpenId(id);
    window.history.replaceState(null, '', '#offer=' + encodeURIComponent(id));
  }

  function back(): void {
    setOpenId('');
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function copyLink(id: string): void {
    const link = window.location.origin + window.location.pathname + '#offer=' + encodeURIComponent(id);
    navigator.clipboard.writeText(link).then(
      () => setCopied(link),
      () => setCopied('Kopiranje ni uspelo — povezavo ročno kopirajte iz naslovne vrstice.'),
    );
  }

  if (selected === undefined) {
    return (
      <section className="panel">
        <h2>Pogled stranke</h2>
        <p className="muted">
          Bralni pregled zamrznjenih ponudb: geometrija v 3D, kosovnica in cena se ne spremenijo,
          tudi če se kasneje spremenijo cenniki ali pravila. Povezava deluje v istem brskalniku —
          do aktivacije baze ni mogoča izmenjava med napravami.
        </p>
        {copied !== '' && <p className="ok-msg small">{copied}</p>}
        {snaps.length === 0 && (
          <p className="muted">Ni še zamrznjenih ponudb. V estimatorju kliknite »Zamrzni kalkulacijo«.</p>
        )}
        {snaps.map((s) => (
          <div className="cv-card" key={s.id}>
            <div className="cv-card-head">
              <strong>{s.label}</strong>
              <span className="snap-kind">{KIND_LABEL[s.kind]}</span>
              <span className="muted small">{fmtDate(s.createdAt)}</span>
              <span className="snap-gross">{s.quote.gross.toFixed(2)} {s.quote.currency}</span>
            </div>
            <div className="rs-actions">
              <button onClick={() => open(s.id)}>Odpri pogled</button>
              <button onClick={() => copyLink(s.id)}>Kopiraj povezavo</button>
            </div>
          </div>
        ))}
      </section>
    );
  }

  const s = selected;
  const model = toModel(s);
  const q = s.quote;

  return (
    <section className="panel cv-detail">
      <div className="cv-head">
        <button onClick={back}>← Vse ponudbe</button>
        <div>
          <h2>{s.label}</h2>
          <p className="muted small">
            {KIND_LABEL[s.kind]} · zamrznjeno {fmtDate(s.createdAt)} · {s.id}
          </p>
        </div>
      </div>

      <div className="cv-price">
        <span className="muted">Skupaj z DDV</span>
        <strong>{q.gross.toFixed(2)} {q.currency}</strong>
        <span className="muted small">DDV {q.vatPct} % · marža {q.marginPct} %</span>
      </div>

      {model !== null && <Model3DView model={model} />}
      {model === null && (
        <p className="warn-msg">Ta snapshot je bil shranjen pred dodanim 3D modelom — zato 3D predogled ni na voljo.</p>
      )}

      <h3>Kosovnica</h3>
      <table>
        <thead>
          <tr><th>Profil</th><th>Kosov</th><th>Skupaj (m)</th><th>Površina (m²)</th><th>Odpad</th></tr>
        </thead>
        <tbody>
          {s.bom.lines.map((l) => (
            <tr key={l.profileId}>
              <td>{l.name}</td>
              <td>{l.qty}</td>
              <td>{(l.totalMm / 1000).toFixed(2)}</td>
              <td>{l.totalM2 !== undefined ? l.totalM2.toFixed(2) : '—'}</td>
              <td>{l.wastePct !== undefined ? l.wastePct + ' %' : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Postavke cene</h3>
      <dl className="quote">
        <div><dt>Material</dt><dd>{eur(q.materialCost)}</dd></div>
        <div><dt>Delo ({q.laborHours} h)</dt><dd>{eur(q.installCost)}</dd></div>
        <div><dt>Prevoz</dt><dd>{eur(q.transport)}</dd></div>
        <div><dt>Marža</dt><dd>{eur(q.marginAmount)}</dd></div>
        <div><dt>Neto</dt><dd>{eur(q.net)}</dd></div>
        <div><dt>DDV</dt><dd>{eur(q.vat)}</dd></div>
        <div className="total"><dt>Skupaj</dt><dd>{eur(q.gross)}</dd></div>
      </dl>

      {s.warnings.length > 0 && (
        <ul className="warnings">
          {s.warnings.map((w, i) => <li key={i}>{w}</li>)}
        </ul>
      )}

      {s.ruleSet !== null && (
        <p className="muted small">
          Uporabljeni rule_set: {s.ruleSet.id} v{s.ruleSet.version} — {s.ruleSet.source}
        </p>
      )}
      <div className="disclaimer">
        <strong>Omejitev sistema:</strong> {STATIC_ASSESSMENT_DISCLAIMER}
      </div>

      <div className="rs-actions">
        <button onClick={() => window.print()}>Natisni ponudbo</button>
        <button onClick={() => copyLink(s.id)}>Kopiraj povezavo</button>
      </div>
      {copied !== '' && <p className="ok-msg small">{copied}</p>}
    </section>
  );
}
