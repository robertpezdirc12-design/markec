import { useState } from 'react';
import type { MarkecProject } from './project';
import DeckEstimator from './DeckEstimator';
import FenceEstimator from './FenceEstimator';
import StairsEstimator from './StairsEstimator';
import FasadaEstimator from './FasadaEstimator';
import BalkonEstimator from './BalkonEstimator';
import NadstreshekEstimator from './NadstreshekEstimator';
import RuleSetManager from './RuleSetManager';
import SnapshotManager from './SnapshotManager';
import ProjectsView from './ProjectsView';

// Sample KPI figures — "primer izgleda, ne dejanski poslovni podatki" (PLAN §1).
const KPI = [
  { label: 'Nova povpraševanja', value: 12 },
  { label: 'Aktivne ponudbe', value: 8 },
  { label: 'Projekti v izvedbi', value: 6 },
  { label: 'Čakajo na montažo', value: 4 },
];

type Tab = 'terasa' | 'ograja' | 'stopnice' | 'fasade' | 'balkoni' | 'nadstreski' | 'pravila' | 'snapshots';
type Section = 'dashboard' | 'studio' | 'offers' | 'projects';

const NAV: Array<{ key: Section; label: string }> = [
  { key: 'dashboard', label: 'Nadzorna plošča' },
  { key: 'studio', label: 'CAD Studio' },
  { key: 'offers', label: 'Ponudbe' },
  { key: 'projects', label: 'Projekti' },
];

const TAB_FOR_KIND: Record<MarkecProject['kind'], Tab> = {
  terasa: 'terasa',
  ograja: 'ograja',
  stopnice: 'stopnice',
  fasada: 'fasade',
  balkon: 'balkoni',
  nadstreshek: 'nadstreski',
};

export default function App() {
  const [tab, setTab] = useState<Tab>('terasa');
  const [section, setSection] = useState<Section>('dashboard');
  const [loadRequest, setLoadRequest] = useState<{ project: MarkecProject; token: number } | undefined>(undefined);

  function openProject(p: MarkecProject): void {
    setTab(TAB_FOR_KIND[p.kind]);
    setLoadRequest({ project: p, token: Date.now() });
    setSection('studio');
  }

  return (
    <main className="app">
      <header className="topbar">
        <h1>MARKEC</h1>
        <nav>
          {NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              className={section === item.key ? 'active' : ''}
              onClick={() => setSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {section === 'dashboard' && (
        <>
          <section className="kpi-row">
            {KPI.map((k) => (
              <div className="kpi" key={k.label}>
                <div className="kpi-value">{k.value}</div>
                <div className="kpi-label">{k.label}</div>
              </div>
            ))}
          </section>
          <p className="muted small">Prikazane številke so primer izgleda, ne dejanski poslovni podatki.</p>
          <button className="cta" onClick={() => setSection('studio')}>Odpri CAD Studio →</button>
        </>
      )}

      {section === 'studio' && (
        <>
          <nav className="tabs">
            <button type="button" className={`tab ${tab === 'terasa' ? 'on' : ''}`} onClick={() => setTab('terasa')}>Terasa</button>
            <button type="button" className={`tab ${tab === 'ograja' ? 'on' : ''}`} onClick={() => setTab('ograja')}>Ograja</button>
            <button type="button" className={`tab ${tab === 'stopnice' ? 'on' : ''}`} onClick={() => setTab('stopnice')}>Stopnice</button>
            <button type="button" className={`tab ${tab === 'fasade' ? 'on' : ''}`} onClick={() => setTab('fasade')}>Fasade</button>
            <button type="button" className={`tab ${tab === 'balkoni' ? 'on' : ''}`} onClick={() => setTab('balkoni')}>Balkoni</button>
            <button type="button" className={`tab ${tab === 'nadstreski' ? 'on' : ''}`} onClick={() => setTab('nadstreski')}>Nadstreški</button>
            <button type="button" className={`tab ${tab === 'pravila' ? 'on' : ''}`} onClick={() => setTab('pravila')}>Pravila (rule set)</button>
            <button type="button" className={`tab ${tab === 'snapshots' ? 'on' : ''}`} onClick={() => setTab('snapshots')}>Snapshoti</button>
          </nav>

          {tab === 'terasa' ? <DeckEstimator loadRequest={loadRequest} />
            : tab === 'ograja' ? <FenceEstimator loadRequest={loadRequest} />
              : tab === 'stopnice' ? <StairsEstimator loadRequest={loadRequest} />
                : tab === 'fasade' ? <FasadaEstimator loadRequest={loadRequest} />
                  : tab === 'balkoni' ? <BalkonEstimator loadRequest={loadRequest} />
                    : tab === 'nadstreski' ? <NadstreshekEstimator loadRequest={loadRequest} />
                      : tab === 'pravila' ? <RuleSetManager />
                        : <SnapshotManager />}
        </>
      )}

      {section === 'offers' && <SnapshotManager />}
      {section === 'projects' && <ProjectsView onOpen={openProject} />}

      <footer className="muted small">
        Faza 1 — jedro (CAD kernel + kalkulator + kosovnica + rule_set + DXF) deluje lokalno.
        Povezava na bazo / SSO sledi, ko se cloud-service znova aktivira.
      </footer>
    </main>
  );
}
