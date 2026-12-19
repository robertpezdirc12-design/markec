// @markec/cad-kernel — public entry.
import type {
  BOM,
  ConstructionParams,
  GeneratedModel,
  MaterialPrice,
  Profile,
  RuleSet,
  WasteRule,
} from '@markec/types';
import { STATIC_ASSESSMENT_DISCLAIMER } from '@markec/types';

import { generateElements } from './kernel';
import { buildBOM } from './bom';

export * from './kernel';
export * from './topview';
export { buildBOM } from './bom';
export type { BOMOptions } from './bom';

export interface GenerateOptions {
  catalog: Profile[];
  wasteRules?: WasteRule[];
  prices?: MaterialPrice[];
  currency?: string;
  /** Versioned construction rule set (rule_set) — cited in warnings. */
  ruleSet?: RuleSet;
}

/**
 * One-stop: params + catalog -> { elements, bom, warnings, disclaimers }.
 * This is the `model.create/update` primitive used by the CAD Studio module
 * and by the calc engine.
 *
 * Every generated model carries the fixed STATIC_ASSESSMENT_DISCLAIMER: the
 * system performs geometric/material checks only and never a static assessment.
 */
export function generate(params: ConstructionParams, opts: GenerateOptions): GeneratedModel {
  const { elements, warnings } = generateElements({ params, catalog: opts.catalog, ruleSet: opts.ruleSet });
  const bom = buildBOM(elements, {
    wasteRules: opts.wasteRules,
    prices: opts.prices,
    catalog: opts.catalog,
    currency: opts.currency,
  });
  return {
    params,
    elements,
    bom,
    warnings,
    disclaimers: [STATIC_ASSESSMENT_DISCLAIMER],
    ...(opts.ruleSet ? { ruleSet: opts.ruleSet } : {}),
  };
}
