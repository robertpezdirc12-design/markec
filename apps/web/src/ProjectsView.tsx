// Globalni pregled shranjenih projektov — odprtje preklopi na ustrezen CAD
// estimator in naloži parametre prek iste poti kot projektna vrstica.

import { useState } from 'react';
import type { MarkecProject } from './project';
import { deleteProject, listProjects } from './project';

const KIND_LABEL: Record<MarkecProject['kind'], string> = {
  terasa: 'Terasa', ograja: 'Ograja', stopnice: 'Stopnice',
  fasada: 'Fasada', balkon: 'Balkon', nadstreshek: 'Nadstrešek',
};

export default function ProjectsView(props: { onOpen: (p: MarkecProject) => void }) {
  const [tick, setTick] = useState(0);
  void tick; // osvežitev seznama po brisanju
  const projects = listProjects();

  return (
    <section className="panel">
      <h2>Projekti</h2>
      <p className="muted">
        Shranjeni projekti iz vseh estimatorjev (lokalna shramba). »Odpri« preklopi na pravi
        tip konstrukcije in naloži vse parametre ter izbrani rule_set.
      </p>
      {projects.length === 0 && (
        <p className="muted">Ni shranjenih projektov. Ustvaritega v poljubnem estimatorju z gumbom »Shrani«.</p>
      )}
      {projects.map((p) => (
        <div className="pj-card" key={p.id}>
          <div className="pj-head">
            <strong>{p.name}</strong>
            <span className="snap-kind">{KIND_LABEL[p.kind]}</span>
            <span className="muted small">rule_set: {p.ruleSetId || 'brez'}</span>
            <span className="muted small">
              {new Date(p.savedAt).toLocaleString('sl-SI')}
            </span>
          </div>
          <div className="rs-actions">
            <button onClick={() => props.onOpen(p)}>Odpri v CAD Studio</button>
            <button
              className="danger"
              onClick={() => {
                if (window.confirm('Izbrišem projekt »' + p.name + '«?')) {
                  deleteProject(p.id);
                  setTick((v) => v + 1);
                }
              }}
            >
              Izbriši
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
