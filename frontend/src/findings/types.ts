import { z } from 'zod'

export const findingItemSchema = z.looseObject({
  id: z.string(),
  kind: z.string(),
  title: z.string(),
  summary: z.string(),
  site: z.string().optional(),
  variables: z.array(z.string()).optional(),
  unit: z.string().optional(),
  status: z.string(),
  value: z.number().optional(),
  ci_low: z.number().optional(),
  ci_high: z.number().optional(),
  confidence: z.number().optional(),
  p_value: z.number().optional(),
  significant: z.boolean().optional(),
  direction: z.enum(['increasing', 'decreasing', 'not_significant']).optional(),
  n_years: z.number().int().optional(),
})

export type FindingItem = z.infer<typeof findingItemSchema>

export const findingsResponseSchema = z.object({
  total: z.number().int(),
  significant_count: z.number().int(),
  sites_count: z.number().int(),
  findings: z.array(findingItemSchema),
})

export type FindingsResponse = z.infer<typeof findingsResponseSchema>

export async function fetchFindings(signal?: AbortSignal): Promise<FindingsResponse> {
  const response = await fetch('/api/findings', { signal })
  if (!response.ok) {
    throw new Error(`Bulgular yüklenemedi: HTTP ${response.status}`)
  }
  const json = await response.json()
  return findingsResponseSchema.parse(json)
}
