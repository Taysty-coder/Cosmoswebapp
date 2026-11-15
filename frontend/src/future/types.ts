import { z } from 'zod'
import { COUNTRY_NAMES, type Country } from '../emissions/types'

export const SCENARIOS = { ssp126: 'SSP1-2.6', ssp245: 'SSP2-4.5', ssp370: 'SSP3-7.0' } as const
export type Scenario = keyof typeof SCENARIOS
export const SCENARIO_NOTES: Record<Scenario, string> = {
  ssp126: 'düşük emisyon varsayımı', ssp245: 'orta emisyon varsayımı', ssp370: 'yüksek emisyon varsayımı',
}
/** Backend'in hazırladığı senaryo yılları (`backend/app/climate/future.json`). */
export const SCENARIO_YEARS = [2030, 2040, 2050, 2060, 2070, 2080, 2090, 2100] as const

/** Gelecek Laboratuvarı seçimi; ASTRA'ya `future` bağlamı olarak aynen gider. */
export interface FutureSelection {
  countries: Country[]
  scenario: Scenario
  year: number
}
export const DEFAULT_FUTURE: FutureSelection = { countries: ['TUR', 'CHN', 'EGY', 'USA'], scenario: 'ssp245', year: 2050 }

export function validFutureSelection(selection: FutureSelection): boolean {
  return selection.countries.length > 0 && new Set(selection.countries).size === selection.countries.length &&
    selection.countries.every((c) => c in COUNTRY_NAMES) && selection.scenario in SCENARIOS &&
    (SCENARIO_YEARS as readonly number[]).includes(selection.year)
}

const pointSchema = z.object({
  year: z.number(), n_models: z.number(), models: z.array(z.string()), status: z.enum(['ok', 'insufficient_data']),
  median: z.number().nullable(), low: z.number().nullable(), high: z.number().nullable(),
})
export type ProjectionPoint = z.infer<typeof pointSchema>

export const projectionsSchema = z.object({
  variable: z.literal('tas'), unit: z.string(), min_models: z.number(),
  reference: z.object({ start_year: z.number(), end_year: z.number() }),
  models: z.array(z.string()), scenario_years: z.array(z.number()),
  scenario_labels: z.record(z.string(), z.string()),
  method: z.string(), notes: z.array(z.string()),
  source: z.object({ title: z.string(), url: z.string() }),
  provenance: z.looseObject({ built_at: z.string().optional(), files: z.number().optional(), expected_files: z.number().optional() }),
  countries: z.array(z.object({
    iso: z.enum(['TUR', 'CHN', 'EGY', 'USA']), name: z.string(), status: z.enum(['ok', 'insufficient_data']),
    box: z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number(), label: z.string(), note: z.string() }),
    reference_models: z.array(z.object({ model: z.string(), mean_c: z.number() })),
    excluded_models: z.array(z.string()),
    historical: z.array(pointSchema),
    scenarios: z.record(z.string(), z.array(pointSchema)),
  })),
})
export type ProjectionsResult = z.infer<typeof projectionsSchema>

export async function fetchProjections(
  query: { countries: Country[]; scenarios: Scenario[] }, signal: AbortSignal,
): Promise<ProjectionsResult> {
  const response = await fetch('/api/future/projections', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query), signal,
  })
  if (!response.ok) throw new Error(response.status === 503
    ? 'İklim projeksiyon verisi henüz hazırlanmadı (HTTP 503).'
    : `Projeksiyonlar yüklenemedi (HTTP ${response.status}). Backend’i kontrol edin.`)
  return projectionsSchema.parse(await response.json())
}

type OkPoint = ProjectionPoint & { median: number; low: number; high: number }

/** Ardışık geçerli noktaları parçalara ayırır; sonuç üretilmeyen yılın üzerinden çizgi geçmez. */
export function segments(points: ProjectionPoint[]): OkPoint[][] {
  const output: OkPoint[][] = []
  let current: OkPoint[] = []
  for (const point of points) {
    if (point.status === 'ok' && point.median !== null && point.low !== null && point.high !== null) {
      current.push(point as OkPoint)
    } else if (current.length) { output.push(current); current = [] }
  }
  if (current.length) output.push(current)
  return output
}

/** Tüm küçük grafikler aynı dikey ölçeği kullanır; ülkeler göz kararı kıyaslanabilir. */
export function sharedDomain(data: ProjectionsResult, scenario: Scenario): [number, number] {
  const values = data.countries
    .flatMap((c) => [...c.historical, ...(c.scenarios[scenario] ?? [])])
    .flatMap((p: ProjectionPoint) => (p.low === null || p.high === null ? [] : [p.low, p.high]))
  if (!values.length) return [-1, 1]
  return [Math.floor(Math.min(0, ...values)), Math.ceil(Math.max(1, ...values))]
}

const boxSchema = z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number(), label: z.string(), note: z.string() })
export type CountryBox = z.infer<typeof boxSchema>

/** `/api/future/countries`: ülkelerin örnek kutuları (backend/app/climate/future.json). */
export const catalogSchema = z.object({
  countries: z.array(z.object({ iso: z.enum(['TUR', 'CHN', 'EGY', 'USA']), name: z.string(), box: boxSchema })),
})
export type CountryInfo = z.infer<typeof catalogSchema>['countries'][number]

export async function fetchCountryCatalog(signal?: AbortSignal): Promise<CountryInfo[]> {
  const response = await fetch('/api/future/countries', { signal })
  if (!response.ok) throw new Error(`Ülke listesi yüklenemedi (HTTP ${response.status}).`)
  return catalogSchema.parse(await response.json()).countries
}

/** Örnek kutunun merkezi: Dünya'daki ülke işaretinin yeri. Yalnızca konumdur, ölçüm değildir. */
export function boxCenter(box: Pick<CountryBox, 'west' | 'south' | 'east' | 'north'>): { latitude: number; longitude: number } {
  return { latitude: (box.south + box.north) / 2, longitude: (box.west + box.east) / 2 }
}

/** İşaretli sıcaklık farkı (yalnızca biçim). */
export const signed = (n: number | null, digits = 2) =>
  n === null
    ? 'Sonuç yok'
    : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('tr-TR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })}`
