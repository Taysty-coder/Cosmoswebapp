/**
 * ASTRA komut sözleşmesi.
 *
 * LLM kod üretmez; yalnızca bu listedeki komutlardan seçer. Backend'den gelen
 * her komut burada doğrulanır, şemaya uymayan hiçbir şey çalıştırılmaz.
 *
 * Bu dosya ortak zemindir (backend tool tanımlarıyla birebir eşleşmelidir):
 * değiştirmeden önce kullanıcıya sor.
 */
import { z } from 'zod'
import { VARIABLE_IDS } from '../analysis/types'
import { BODY_IDS } from '../data/bodies'
import { PANEL_IDS } from '../store/types'

export const bodyIdSchema = z.enum(BODY_IDS)
export const panelIdSchema = z.enum(PANEL_IDS)

/** Veri seti kimliği: kısa, yalnızca harf/rakam/tire/alt çizgi. */
export const datasetIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_-]*$/i, 'Geçersiz veri seti kimliği')

export const MAX_COMPARE_TARGETS = 4

export const focusPlanetSchema = z.strictObject({
  action: z.literal('focus_planet'),
  target: bodyIdSchema,
})

export const compareBodiesSchema = z.strictObject({
  action: z.literal('compare_bodies'),
  targets: z
    .array(bodyIdSchema)
    .min(2)
    .max(MAX_COMPARE_TARGETS)
    .refine((targets) => new Set(targets).size === targets.length, {
      message: 'Karşılaştırılan cisimler birbirinden farklı olmalı',
    }),
})

export const openPanelSchema = z.strictObject({
  action: z.literal('open_panel'),
  panel: panelIdSchema,
})

export const showDatasetSchema = z.strictObject({
  action: z.literal('show_dataset'),
  id: datasetIdSchema,
})

/** Çalışma alanı kimliği (`backend/app/data/sites.json`). */
export const siteIdSchema = z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/, 'Geçersiz alan kimliği')

/**
 * Faz 5 (onaylandı): ASTRA'nın öneri kartı. Kendiliğinden çalışmaz; kullanıcı karta
 * tıklayınca seçili alan, karşılaştırma alanı ve değişken store'a yazılır. `label`
 * backend'de üretilir; `reason` modelden gelir ve sayı içeremez.
 */
export const showAnalysisSchema = z.strictObject({
  action: z.literal('show_analysis'),
  site: siteIdSchema,
  compareSite: siteIdSchema.nullable(),
  variable: z.enum(VARIABLE_IDS).nullable(),
  label: z.string().min(1).max(200),
  reason: z.string().max(200).regex(/^\D*$/, 'Gerekçe sayı içeremez').nullable(),
}).refine((command) => command.compareSite !== command.site, {
  message: 'Karşılaştırılan alanlar birbirinden farklı olmalı',
})

export const commandSchema = z.union([
  z.discriminatedUnion('action', [
    focusPlanetSchema,
    compareBodiesSchema,
    openPanelSchema,
    showDatasetSchema,
  ]),
  showAnalysisSchema,
])

export type Command = z.infer<typeof commandSchema>
export type CommandAction = Command['action']

export const COMMAND_ACTIONS = [
  'focus_planet',
  'compare_bodies',
  'open_panel',
  'show_dataset',
  'show_analysis',
] as const satisfies readonly CommandAction[]
