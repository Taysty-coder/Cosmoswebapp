import { z } from 'zod'

export const CATEGORIES = ['meteor', 'eclipse', 'launch'] as const
export type Category = typeof CATEGORIES[number]

export const CATEGORY_LABELS: Record<Category, string> = {
  meteor: 'Meteor yağmuru',
  eclipse: 'Tutulma',
  launch: 'Roket fırlatması',
}

const time = z.iso.datetime({ offset: true }).nullable()
const date = z.iso.date().nullable()
const httpsUrl = z.url({ protocol: /^https$/ })

const eventSchema = z.object({
  id: z.string(),
  category: z.enum(CATEGORIES),
  title: z.string(),
  precision: z.enum(['second', 'minute', 'hour', 'day', 'unknown']),
  status: z.enum(['predicted', 'go', 'to_confirm', 'to_determine', 'hold', 'in_flight',
    'deployed', 'success', 'partial_failure', 'failure']),
  sourceName: z.string(),
  sourceUrl: httpsUrl,
  description: z.string().nullable(),
  date, dateEnd: date, activityStart: date, activityEnd: date,
  startTime: time, endTime: time, peakTime: time, peakEndTime: time, lastUpdated: time,
  windowStart: time.default(null), windowEnd: time.default(null), windowSourceUrl: httpsUrl.nullable().default(null),
  location: z.string().nullable(),
  visibility: z.string().nullable(),
  observation: z.string().nullable(),
  provider: z.string().nullable(),
  mission: z.string().nullable(),
  rocket: z.string().nullable(),
  image: z.object({ url: httpsUrl, credit: z.string(), license: z.string(), licenseUrl: httpsUrl }).nullable(),
})

export const astronomyFeedSchema = z.object({
  events: z.array(eventSchema),
  catalogYears: z.array(z.number().int()).min(1),
  catalogReviewedOn: z.iso.date(),
  launches: z.object({
    status: z.enum(['fresh', 'stale', 'unavailable']),
    checkedAt: time,
    hasMore: z.boolean(),
  }),
})

export type AstronomyEvent = z.infer<typeof eventSchema>
export type AstronomyFeed = z.infer<typeof astronomyFeedSchema>
