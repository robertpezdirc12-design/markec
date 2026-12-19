import { useState } from 'react';
import DeckEstimator from './DeckEstimator';
import FenceEstimator from './FenceEstimator';
import StairsEstimator from './StairsEstimator';
import FasadaEstimator from './FasadaEstimator';
import BalkonEstimator from './BalkonEstimator';
import NadstreshekEstimator from './NadstreshekEstimator';
import RuleSetManager from './RuleSetManager';
import SnapshotManager from './SnapshotManager';

// Sample KPI figures — "primer izgleda, ne dejanski poslovni podatki" (PLAN §1).
// Real data comes from the cloud DB once the backend binding is retried.
const KPI = [
  { label: 'Nova povpraševanja', value: 12 },
  { label: 'Aktivne ponudbe', value: 8 },
  { label: 'Projekti v izvedbi', value: 6 },
  { label: 'Čakajo na montažo', value: 4 },
];

type Tab = 'terasa' | 'ograja' | 'stopnice' | 'fasade' | 'balkoni' | 'nadstreski' | 'pravila' | 'snapshots';

export default function App() {
  const [tab, setTab] = useState<Tab>('terasa');

  return (
    <main className="app">
      <header className="topbar">
        <h1>MARKEC</h1>
        <nav>
          <span className="active">Nadzorna plošča</span>
          <span>CAD Studio</span>
          <span>Ponudbe</span>
          <span>Projekti</span>
        </nav>
      </header>

      <section className="kpi-row">
        {KPI.map((k) => (
          <div className="kpi" key={k.label}>
            <div className="kpi-value">{k.value}</div>
            <div className="kpi-label">{k.label}</div>
          </div>
        ))}
      </section>
      <p className="muted small">Prikazane številke so primer izgleda, ne dejanski poslovni podatki.</p>

      <nav className="tabs">
        <button
          type="button"
          className={`tab ${tab === 'terasa' ? 'on' : ''}`}
          onClick={() => setTab('terasa')}
        >
          Terasa
        </button>
        <button
          type="button"
          className={`tab ${tab === 'ograja' ? 'on' : ''}`}
          onClick={() => setTab('ograja')}
        >
          Ograja
        </button>
        <button
          type="button"
          className={`tab ${tab === 'stopnice' ? 'on' : ''}`}
          onClick={() => setTab('stopnice')}
        >
          Stopnice
        </button>
        <button
          type="button"
          className={`tab ${tab === 'fasade' ? 'on' : ''}`}
          onClick={() => setTab('fasade')}
        >
          Fasade
        </button>
        <button
          type="button"
          className={`tab ${tab === 'balkoni' ? 'on' : ''}`}
          onClick={() => setTab('balkoni')}
        >
          Balkoni
        </button>
        <button
          type="button"
          className={`tab ${tab === 'nadstreski' ? 'on' : ''}`}
          onClick={() => setTab('nadstreski')}
        >
          Nadstreški
        </button>
        <button
          type="button"
          className={`tab ${tab === 'pravila' ? 'on' : ''}`}
          onClick={() => setTab('pravila')}
        >
          Pravila (rule set)
        </button>
        <button
          type="button"
          className={`tab ${tab === 'snapshots' ? 'on' : ''}`}
          onClick={() => setTab('snapshots')}
        >
          Snapshoti
        </button>
      </nav>

      {tab === 'terasa' ? <DeckEstimator /> : tab === 'ograja' ? <FenceEstimator /> : tab === 'stopnice' ? <StairsEstimator /> : tab === 'fasade' ? <FasadaEstimator /> : tab === 'balkoni' ? <BalkonEstimator /> : tab === 'pravila' ? <RuleSetManager /> : tab === 'snapshots' ? <SnapshotManager /> : <NadstreshekEstimator />}

      <footer className="muted small">
        Faza 1 — jedro (CAD kernel + kalkulator + kosovnica + rule_set + DXF) deluje lokalno.
        Povezava na bazo / SSO sledi, ko se cloud-service znova aktivira.
      </footer>
    </main>
  );
}
