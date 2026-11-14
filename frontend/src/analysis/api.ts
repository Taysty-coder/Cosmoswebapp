import type { z } from 'zod'
import {
  comparisonSchema, siteAnalysisSchema, sitesResponseSchema,
  type Comparison, type Site, type SiteAnalysis,
} from './types'

export const SITES_ENDPOINT = '/api/sites'
export const ANALYSES_ENDPOINT = '/api/analyses'
export const COMPARISONS_ENDPOINT = '/api/comparisons'

const CONNECTION_ERROR = 'Backend’e bağlanılamadı. Backend’in çalıştığını kontrol edip tekrar deneyin.'

async function request<T extends z.ZodType>(schema: T, url: string, init: RequestInit): Promise<z.infer<T>> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new Error(CONNECTION_ERROR)
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = (body as { detail?: { message?: unknown } } | null)?.detail?.message
    // Vite vekili backend kapalıyken 5xx döndürür; gövdede backend'in kendi mesajı olmaz.
    throw new Error(typeof message === 'string' ? message
      : response.status >= 500 ? CONNECTION_ERROR : `İstek reddedildi (HTTP ${response.status}).`)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new Error('Backend beklenmeyen biçimde bir analiz yanıtı döndürdü.')
  return parsed.data
}

const post = (body: object, signal: AbortSignal): RequestInit => ({
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
})

export async function fetchSites(signal: AbortSignal): Promise<Site[]> {
  return (await request(sitesResponseSchema, SITES_ENDPOINT, { signal })).sites
}

export function fetchAnalysis(site: string, signal: AbortSignal): Promise<SiteAnalysis> {
  return request(siteAnalysisSchema, ANALYSES_ENDPOINT, post({ site }, signal))
}

export function fetchComparison(siteA: string, siteB: string, signal: AbortSignal): Promise<Comparison> {
  return request(comparisonSchema, COMPARISONS_ENDPOINT, post({ site_a: siteA, site_b: siteB }, signal))
}
