// Lebdeči povzetek: ključne mere, cena in število opozoril ostanejo vidni
// tudi ko uporabnik drsi po dolgi strani estimatorja.

import type { GeneratedModel, Quote } from '@markec/types';
import { eur } from './demo-data';

function dimText(p: GeneratedModel['params']): string {
  switch (p.type) {
    case 'DECK': return p.length + ' × ' + p.width + ' mm';
    case 'FENCE': return p.length + ' × ' + p.height + ' mm';
    case 'STAIRS': return 'vzpon ' + p.totalRise + ' · širina ' + p.width + ' mm';
    case 'FASADA': return p.length + ' × ' + p.height + ' mm';
    case 'BALKON': return p.length + ' × ' + p.width + ' mm';
    case 'NADSTRESHEK': return p.length + ' × ' + p.depth + ' mm';
  }
}

export default function LiveSummary(props: {
  model: GeneratedModel;
  quote: Quote;
  warningCount: number;
}) {
  return (
    <div className="live-summary">
      <div>
        <span className="ls-label">Mere</span>
        <strong>{dimText(props.model.params)}</strong>
      </div>
      <div>
        <span className="ls-label">Skupaj z DDV</span>
        <strong className="ls-price">{eur(props.quote.gross)}</strong>
      </div>
      <div>
        <span className="ls-label">Opozorila</span>
        <strong className={props.warningCount > 0 ? 'ls-warn' : ''}>{props.warningCount}</strong>
      </div>
      <div>
        <span className="ls-label">Kosovnica</span>
        <strong>{props.model.bom.lines.length} profilov</strong>
      </div>
    </div>
  );
}
