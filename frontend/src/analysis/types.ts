/**
 * Faz 4 analiz uç noktalarının (`/api/sites`, `/api/analyses`, `/api/comparisons`)
 * yanıt şemaları. Sayıları backend üretir; arayüz yalnızca doğrular ve gösterir.
 */
import { z } from 'zod'

export const VARIABLE_IDS = ['T2M', 'PRECTOTCORR', 'NDVI'] as const
export type VariableId = (typeof VARIABLE_IDS)[number]

/** Sekmelerde görünen kısa adlar; tam ad ve birim backend yanıtından gelir. */
export const VARIABLE_SHORT_LABELS: Record<VariableId, string> = {
  T2M: 'Sıcaklık',
  PRECTOTCORR: 'Yağış',
  NDVI: 'Bitki örtüsü (NDVI)',
}

const statusSchema = z.enum(['ok', 'insufficient_data'])
const periodSchema = z.object({ start_year: z.number().int(), end_year: z.number().int() })
const problemShape = { reason: z.string().optional(), message: z.string().optional() }

export const siteSchema = z.looseObject({
  id: z.string().min(1),
  name: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  description: z.string(),
})
export const sitesResponseSchema = z.object({ sites: z.array(siteSchema).min(1) })

const referenceSchema = z.looseObject({
  start_year: z.number().int(),
  end_year: z.number().int(),
  min_years_per_calendar_month: z.number().int().optional(),
  samples_per_calendar_month: z.array(z.number().int()).optional(),
})

const trendSchema = z.looseObject({
  id: z.string(),
  status: statusSchema,
  unit: z.string(),
  method: z.string(),
  source: z.string(),
  ...problemShape,
  slope_per_decade: z.number().optional(),
  ci_low: z.number().optional(),
  ci_high: z.number().optional(),
  confidence: z.number().optional(),
  p_value: z.number().optional(),
  significant: z.boolean().optional(),
  direction: z.enum(['increasing', 'decreasing', 'not_significant']).optional(),
  n_years: z.number().int().optional(),
  period: periodSchema.optional(),
  line: z.array(z.object({ year: z.number(), value: z.number(), low: z.number(), high: z.number() })).optional(),
})

const variableAnalysisSchema = z.looseObject({
  recent_ndvi: z.object({
    period: periodSchema,
    coverage_fraction: z.number().min(0).max(1),
    period_mean: z.number().nullable(),
    monthly_counts: z.array(z.number().int().nonnegative()).length(12),
    annual: z.array(z.object({
      year: z.number().int(), n_months: z.number().int(), mean: z.number().nullable(),
      paired_months: z.number().int(), change_from_previous: z.number().nullable(),
    })),
    seasonal: z.array(z.object({
      season: z.enum(['winter', 'spring', 'summer', 'autumn']),
      n_months: z.number().int(), mean: z.number().nullable(),
    })),
    trend: z.discriminatedUnion('status', [
      z.object({ status: z.literal('ok'), slope_per_year: z.number() }),
      z.object({ status: z.literal('insufficient_data'), message: z.string() }),
    ]),
    min_paired_months: z.number().int(),
    min_years_per_calendar_month: z.number().int(),
  }).optional(),
  observations: z.object({
    period: periodSchema,
    points: z.array(z.object({
      year: z.number().int(), month: z.number().int(), value: z.number().nullable(),
      change_from_previous_year: z.number().nullable().optional(),
    })),
  }).optional(),
  variable: z.enum(VARIABLE_IDS),
  label: z.string(),
  unit: z.string(),
  unit_note: z.string(),
  source: z.string(),
  data_kind: z.enum(['reanalysis', 'satellite']),
  resolution: z.string(),
  coverage: z.object({
    expected_months: z.number().int(),
    valid_months: z.number().int(),
    first_valid: z.string().nullable(),
    last_valid: z.string().nullable(),
  }),
  anomaly: z.looseObject({
    id: z.string(),
    status: statusSchema,
    unit: z.string(),
    reference: referenceSchema,
    ...problemShape,
    n: z.number().int().optional(),
    points: z.array(z.object({
      year: z.number().int(), month: z.number().int().min(1).max(12),
      value: z.number().nullable(), anomaly: z.number().nullable(),
    })),
  }),
  annual: z.array(z.object({ year: z.number().int(), n_months: z.number().int(), mean: z.number().nullable() })),
  trend: trendSchema,
})

const rateWindowSchema = z.looseObject({
  status: statusSchema,
  ...problemShape,
  value: z.number().optional(),
  n_flagged: z.number().int().optional(),
  n_months: z.number().int().optional(),
  period: periodSchema.optional(),
})

const featureSchema = z.looseObject({
  id: z.string(),
  key: z.string(),
  kind: z.enum(['trend', 'rate']),
  label: z.string(),
  unit: z.string(),
  status: statusSchema,
  ...problemShape,
  value: z.number().optional(),
  // eğilim
  ci_low: z.number().optional(),
  ci_high: z.number().optional(),
  p_value: z.number().optional(),
  significant: z.boolean().optional(),
  direction: z.enum(['increasing', 'decreasing', 'not_significant']).optional(),
  n_years: z.number().int().optional(),
  // oran
  n_flagged: z.number().int().optional(),
  n_months: z.number().int().optional(),
  period: periodSchema.optional(),
  recent: rateWindowSchema.optional(),
  threshold: z.looseObject({ expected_in_reference: z.number().nullable().optional() }).nullable().optional(),
})

export const siteAnalysisSchema = z.looseObject({
  site: siteSchema,
  period: periodSchema,
  reference: periodSchema,
  variables: z.object({
    T2M: variableAnalysisSchema, PRECTOTCORR: variableAnalysisSchema, NDVI: variableAnalysisSchema,
  }),
  fingerprint: z.object({ id: z.string(), features: z.array(featureSchema) }),
  relationships: z.array(z.looseObject({
    id: z.string(), variables: z.array(z.enum(VARIABLE_IDS)), status: statusSchema,
    coefficient: z.number().optional(), n_months: z.number().optional(),
    message: z.string().optional(), spatial_support: z.string(),
    period: z.object({ start: z.string(), end: z.string() }).nullable().optional(),
    sources: z.array(z.string()).optional(),
  })).optional(),
  notes: z.array(z.string()),
})

const comparisonFeatureSchema = z.looseObject({
  id: z.string(),
  key: z.string(),
  kind: z.enum(['trend', 'rate']),
  label: z.string(),
  unit: z.string(),
  status: statusSchema,
  ...problemShape,
  a: z.number().optional(),
  b: z.number().optional(),
  difference_a_minus_b: z.number().optional(),
  direction_relation: z.enum(['same', 'opposite', 'undetermined']).optional(),
  ci_overlap: z.boolean().optional(),
  recent_a: z.number().nullable().optional(),
  recent_b: z.number().nullable().optional(),
  recent_difference_a_minus_b: z.number().nullable().optional(),
})

export const comparisonSchema = z.looseObject({
  id: z.string(),
  same_site: z.boolean(),
  period: periodSchema,
  reference: periodSchema,
  a: siteAnalysisSchema,
  b: siteAnalysisSchema,
  features: z.array(comparisonFeatureSchema),
  notes: z.array(z.string()),
})

export type Site = z.infer<typeof siteSchema>
export type VariableAnalysis = z.infer<typeof variableAnalysisSchema>
export type TrendFinding = z.infer<typeof trendSchema>
export type Feature = z.infer<typeof featureSchema>
export type SiteAnalysis = z.infer<typeof siteAnalysisSchema>
export type ComparisonFeature = z.infer<typeof comparisonFeatureSchema>
export type Comparison = z.infer<typeof comparisonSchema>

export type AnalysisStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Seçili alan(lar) için yüklenen analiz. Tek alanda `comparison` null'dır. */
export interface AnalysisState {
  status: AnalysisStatus
  error: string | null
  result: SiteAnalysis | null
  comparison: Comparison | null
}
