import { useState } from 'react';
import type { MarkecProject } from './project';
import { listProjects } from './project';
import { listSnapshots } from './snapshotStore';
import { allRuleSets } from './ruleSetStore';
import { systemTemplates, userTemplates } from './templateStore';
import DeckEstimator from './DeckEstimator';
import FenceEstimator from './FenceEstimator';
import StairsEstimator from './StairsEstimator';
import FasadaEstimator from './FasadaEstimator';
import BalkonEstimator from './BalkonEstimator';
import NadstreshekEstimator from './NadstreshekEstimator';
import RuleSetManager from './RuleSetManager';
import SnapshotManager from './SnapshotManager';
import CustomerView from './CustomerView';
import ProjectsView from './ProjectsView';
import QuickStart from './QuickStart';


type Tab = 'terasa' | 'ograja' | 'stopnice' | 'fasade' | 'balkoni' | 'nadstreski' | 'pravila' | 'snapshots';
type Section = 'dashboard' | 'studio' | 'offers' | 'projects' | 'customer';

const NAV: Array<{ key: Section; label: string }> = [
  { key: 'dashboard', label: 'Nadzorna plošča' },
  { key: 'studio', label: 'CAD Studio' },
  { key: 'offers', label: 'Ponudbe' },
  { key: 'projects', label: 'Projekti' },
  { key: 'customer', label: 'Pogled stranke' },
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
  const [customerId, setCustomerId] = useState('');

  const kpis = [
    { label: 'Shranjeni projekti', value: listProjects().length },
    { label: 'Zamrznjene ponudbe', value: listSnapshots().length },
    { label: 'Rule seti', value: allRuleSets().length },
    { label: 'Predloge', value: systemTemplates().length + userTemplates().length },
  ];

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
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <div className="kpi-value">{k.value}</div>
                <div className="kpi-label">{k.label}</div>
              </div>
            ))}
          </section>
          <p className="muted small">Števila izhajajo iz lokalne shrambe v tem brskalniku.</p>
          <button className="cta" onClick={() => setSection('studio')}>Odpri CAD Studio — strokovni način →</button>
          <QuickStart onStart={openProject} />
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

      {section === 'offers' && <SnapshotManager onCustomerView={(id) => { setCustomerId(id); setSection('customer'); }} />}
      {section === 'customer' && <CustomerView initialId={customerId} />}
      {section === 'projects' && <ProjectsView onOpen={openProject} />}

      <footer className="muted small">
        Faza 1 — jedro (CAD kernel + kalkulator + kosovnica + rule_set + DXF) deluje lokalno.
        Povezava na bazo / SSO sledi, ko se cloud-service znova aktivira.
      </footer>
    </main>
  );
}
