import { useMemo } from 'react';
import type { BOM, Profile } from '@markec/types';
import { buildNestingPlan } from '@markec/bom-nesting';

/**
 * Cut-optimization (razrez) view — BACKLOG prednost št. 3.
 * Shows the FFD nesting plan per profile: bar strips with cut segments,
 * bar counts and utilization. Flags any piece longer than the stock bar
 * (catalog inconsistency) instead of hiding it.
 */
export default function NestingView({ bom, catalog }: { bom: BOM; catalog: Profile[] }) {
  const plans = useMemo(() => buildNestingPlan(bom, catalog), [bom, catalog]);
  const nameOf = (id: string) => catalog.find((p) => p.id === id)?.name ?? id;

  if (plans.length === 0) return null;

  const totalBars = plans.reduce((s, p) => s + p.barsNeeded, 0);
  const avgUtil = Math.round(
    (plans.reduce((s, p) => s + p.utilizationPct, 0) / plans.length) * 10,
  ) / 10;

  return (
    <div className="panel view2d">
      <h3>Razrez (nesting) <small>FFD optimizacija po standardnih palicah — prednost št. 3</small></h3>
      <div className="nest-summary">
        <span className="nest-chip">Palic skupaj: <strong>{totalBars}</strong></span>
        <span className="nest-chip">Povprečna izkoriščenost: <strong>{avgUtil} %</strong></span>
        <span className="nest-chip">Rez (kerf): <strong>3 mm</strong></span>
      </div>

      {plans.map((plan) => {
        const overlong = plan.lines.some((l) =>
          l.cuts.some((c) => c.end > plan.stockBarMm),
        );
        const shown = plan.lines.slice(0, 6);
        const rest = plan.lines.length - shown.length;
        return (
          <div className="nest-plan" key={plan.profileId}>
            <div className="nest-head">
              <strong>{nameOf(plan.profileId)}</strong>
              <span className="muted small">
                {plan.barsNeeded} palic × {plan.stockBarMm} mm · {plan.piecesNeeded} kosov ·
                izkoriščenost {plan.utilizationPct} %
              </span>
            </div>
            {overlong && (
              <div className="error">
                ⚠️ Kos je daljši od standardne palice ({plan.stockBarMm} mm) — preverite katalog ali razrežite po meri.
              </div>
            )}
            <div className="nest-bars">
              {shown.map((line, bi) => (
                <div className="nest-bar" key={bi} title={`Palica ${bi + 1}: ${line.piecesPerBar} kosov`}>
                  {line.cuts.map((c, ci) => (
                    <div
                      key={ci}
                      className="nest-seg"
                      style={{ width: `${Math.min(100, ((c.end - c.start) / plan.stockBarMm) * 100)}%` }}
                    >
                      {(c.end - c.start) >= 400 ? `${(c.end - c.start) / 1000} m` : ''}
                    </div>
                  ))}
                  {(() => {
                    const usedEnd = line.cuts.length > 0 ? line.cuts[line.cuts.length - 1].end : 0;
                    const leftPct = Math.max(0, ((plan.stockBarMm - usedEnd) / plan.stockBarMm) * 100);
                    return leftPct > 0.5 ? (
                      <div className="nest-left" style={{ width: `${leftPct}%` }}>
                        {plan.stockBarMm - usedEnd >= 400 ? `${((plan.stockBarMm - usedEnd) / 1000).toFixed(2)} m odpadka` : ''}
                      </div>
                    ) : null;
                  })()}
                </div>
              ))}
            </div>
            {rest > 0 && (
              <div className="muted small">… in še {rest} enakih palic.</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
