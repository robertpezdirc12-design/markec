import { useRef, useState } from 'react';
import {
  type BalkonInputs, type DeckInputs, type FasadaInputs, type FenceInputs, type MarkecProject, type NadstreshekInputs, type StairsInputs,
  deleteProject, isValidProject, listProjects, saveProject,
} from './project';

interface Props {
  kind: 'terasa' | 'ograja' | 'stopnice' | 'fasada' | 'balkon' | 'nadstreshek';
  inputs: DeckInputs | FenceInputs | StairsInputs | FasadaInputs | BalkonInputs | NadstreshekInputs;
  ruleSetId: string;
  onLoad: (p: MarkecProject) => void;
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
}

/**
 * Lokalna projektna persistenca (BACKLOG D-delno, do prihoda baze):
 * Shrani / Naloži / Izbriši v localStorage + izvoz/uvoz JSON datoteke.
 * Struktura MarkecProject je 1:1 z bodočo shemo — migracija = zamenjava
 * skladišča, ne sheme.
 */
export default function ProjectBar({ kind, inputs, ruleSetId, onLoad }: Props) {
  const [name, setName] = useState('');
  const [projects, setProjects] = useState(() => listProjects());
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => setProjects(listProjects());

  const handleSave = () => {
    const p: MarkecProject = {
      id: newId(),
      kind,
      name: name.trim() || `${kind} ${new Date().toLocaleDateString('sl-SI')}`,
      ruleSetId,
      inputs: { ...inputs },
      savedAt: new Date().toISOString(),
    };
    saveProject(p);
    refresh();
    setMsg({ kind: 'ok', text: `Projekt »${p.name}« shranjen.` });
  };

  const handleDelete = (id: string) => {
    deleteProject(id);
    refresh();
    setMsg({ kind: 'ok', text: 'Projekt izbrisan.' });
  };

  const handleExport = () => {
    const p: MarkecProject = {
      id: newId(),
      kind,
      name: name.trim() || `${kind} ${new Date().toLocaleDateString('sl-SI')}`,
      ruleSetId,
      inputs: { ...inputs },
      savedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `markec-${kind}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (file: File) => {
    file.text()
      .then((text) => {
        const parsed = JSON.parse(text) as unknown;
        if (!isValidProject(parsed)) {
          setMsg({ kind: 'err', text: 'Datoteka ni veljaven MARKEC projekt (manjkajo polja kind/inputs/ruleSetId).' });
          return;
        }
        onLoad({ ...parsed, savedAt: parsed.savedAt ?? new Date().toISOString() });
        setMsg({ kind: 'ok', text: `Projekt »${parsed.name}« naložen.` });
      })
      .catch(() => setMsg({ kind: 'err', text: 'Napaka pri branju JSON datoteke.' }));
  };

  return (
    <div className="proj-bar">
      <input
        type="text"
        className="proj-name"
        placeholder={`Ime projekta (${kind})`}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="button" className="proj-btn" onClick={handleSave}>Shrani</button>
      <button type="button" className="proj-btn" onClick={handleExport}>Izvozi JSON</button>
      <button type="button" className="proj-btn" onClick={() => fileRef.current?.click()}>Uvozi JSON</button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImport(f);
          e.target.value = '';
        }}
      />
      {projects.length > 0 && (
        <select
          className="proj-select"
          defaultValue=""
          onChange={(e) => {
            const p = projects.find((x) => x.id === e.target.value);
            if (p) {
              onLoad(p);
              setMsg({ kind: 'ok', text: `Projekt »${p.name}« naložen.` });
            }
            e.currentTarget.selectedIndex = 0;
          }}
        >
          <option value="">Naloži shranjen ({projects.length})…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.kind} · {new Date(p.savedAt).toLocaleString('sl-SI')}
            </option>
          ))}
        </select>
      )}
      {projects.length > 0 && (
        <button
          type="button"
          className="proj-btn proj-danger"
          title="Izbriši zadnji izbrani projekt iz seznama"
          onClick={() => {
            if (projects[0]) handleDelete(projects[0].id);
          }}
        >
          Izbriši zadnjega
        </button>
      )}
      {msg && <span className={`small ${msg.kind === 'ok' ? 'muted' : 'error'}`}>{msg.text}</span>}
    </div>
  );
}
