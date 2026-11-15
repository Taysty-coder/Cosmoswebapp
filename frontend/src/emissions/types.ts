import { z } from 'zod'

export const COUNTRY_NAMES = { TUR: 'Türkiye', CHN: 'Çin', EGY: 'Mısır', USA: 'ABD' } as const
export type Country = keyof typeof COUNTRY_NAMES

/** CO₂ değerinin Türkçe gösterimi (yalnızca biçim). */
export const formatCo2 = (n: number | null, digits = 2) => n === null ? 'Veri yok' : n.toLocaleString('tr-TR', { maximumFractionDigits: digits })
export interface EmissionsSelection {
  countries: Country[]
  start_year: number
  end_year: number
  metric: 'co2' | 'co2_per_capita'
  focus_year: number
}
export const DEFAULT_EMISSIONS: EmissionsSelection = {
  countries: ['TUR', 'CHN', 'EGY', 'USA'], start_year: 2001, end_year: 2025, metric: 'co2', focus_year: 2025,
}
export const emissionsSchema = z.object({
  metric: z.enum(['co2', 'co2_per_capita']), unit: z.string(), definition: z.string(),
  period: z.object({ start_year: z.number(), end_year: z.number() }),
  common_years: z.array(z.number()), notes: z.array(z.string()), method: z.string(),
  provenance: z.looseObject({ sources: z.record(z.string(), z.looseObject({
    url: z.string(), downloaded_at: z.string(), last_modified: z.string().nullable(),
  })).optional() }),
  countries: z.array(z.object({
    iso: z.enum(['TUR', 'CHN', 'EGY', 'USA']), name: z.string(),
    n_years: z.number(), missing_years: z.array(z.number()), status: z.enum(['ok', 'insufficient_data']),
    period_change_pct: z.number().nullable(), period_change_reason: z.string().nullable(),
    points: z.array(z.object({ year: z.number(), value: z.number().nullable(),
      annual_change: z.number().nullable(), annual_change_pct: z.number().nullable() })),
  })),
})
export type EmissionsResult = z.infer<typeof emissionsSchema>

export async function fetchEmissions(selection: EmissionsSelection, signal: AbortSignal): Promise<EmissionsResult> {
  const { focus_year: _year, ...body } = selection
  const response = await fetch('/api/emissions/comparisons', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  if (!response.ok) throw new Error(`CO₂ analizi yüklenemedi (HTTP ${response.status}). Backend’i kontrol edin.`)
  return emissionsSchema.parse(await response.json())
}

export const reductionsSchema = z.object({
  metric: z.enum(['co2', 'co2_per_capita']), unit: z.string(), year: z.number(),
  percents: z.array(z.number()), method: z.string(), notes: z.array(z.string()),
  countries: z.array(z.object({
    iso: z.enum(['TUR', 'CHN', 'EGY', 'USA']), name: z.string(), value: z.number().nullable(),
    status: z.enum(['ok', 'insufficient_data']),
    scenarios: z.array(z.object({ percent: z.number(), reduced: z.number(), remaining: z.number() })),
  })),
})
export type ReductionsResult = z.infer<typeof reductionsSchema>

export async function fetchReductions(
  query: { countries: Country[]; year: number; metric: 'co2' | 'co2_per_capita' }, signal: AbortSignal,
): Promise<ReductionsResult> {
  const response = await fetch('/api/emissions/reductions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query), signal,
  })
  if (!response.ok) throw new Error(`Azaltım senaryosu yüklenemedi (HTTP ${response.status}).`)
  return reductionsSchema.parse(await response.json())
}
