import type { VariableId } from '../analysis/types'
import { COUNTRY_NAMES, type Country } from '../emissions/types'
import { SCENARIOS, type Scenario } from '../future/types'
import type { ActiveView } from '../store/types'

/**
 * Seçime göre ASTRA soru önerileri (GOREVLER.md, A4).
 *
 * Modelden değil hazır şablondan gelir: anında görünür, kota harcamaz ve tıklanmadan
 * istek gitmez. Metinlerde rakam yalnızca yıl ve senaryo adı olarak geçer; ölçüm değeri
 * geçmez. Her bağlam tam üç öneri üretir.
 */
export interface Suggestion {
  /** Seçim değişince değişen kimlik. */
  id: string
  /** Düğmede görünen metin. */
  label: string
  /** ASTRA'ya gönderilen mesaj. */
  message: string
}

export interface SuggestionContext {
  activeView: ActiveView
  /** Seçili alanın (A) görünen adı; seçim yoksa null. */
  siteName: string | null
  /** Karşılaştırılan alanın (B) görünen adı. */
  compareSiteName: string | null
  variable: VariableId
  /** Seçili alanın analiz dönemi; analiz yüklenmediyse null. */
  period: { start: number; end: number } | null
  countries: Country[]
  startYear: number
  endYear: number
  scenario: Scenario
  projectionYear: number
}

export type SuggestionKind = 'home' | 'site' | 'compare' | 'country' | 'countries' | 'findings'

/** Cümle içinde geçen değişken adları. */
const VARIABLE_WORDS: Record<VariableId, string> = {
  T2M: 'sıcaklık',
  PRECTOTCORR: 'yağış',
  NDVI: 'bitki örtüsü (NDVI)',
}
const VARIABLE_ORDER: VariableId[] = ['T2M', 'PRECTOTCORR', 'NDVI']

/** Hangi bağlamın önerileri gösterilir. */
export function suggestionKind(context: SuggestionContext): SuggestionKind {
  const { activeView } = context
  if (activeView === 'emissions' || activeView === 'future') return context.countries.length === 1 ? 'country' : 'countries'
  if (activeView === 'discoveries') return 'findings'
  // Alan seçimi alan görünümlerinde ve tam ekran sohbette geçerlidir; ana sayfa genel sorular sorar.
  if ((activeView === 'explore' || activeView === 'data' || activeView === 'astra') && context.siteName) {
    return context.compareSiteName ? 'compare' : 'site'
  }
  return 'home'
}

const HEADINGS: Record<SuggestionKind, string> = {
  home: 'Neyi araştırmak istersin?',
  site: 'Bu alan için ne sormak istersin?',
  compare: 'Bu iki alan için ne sormak istersin?',
  country: 'Bu ülkenin karbon salımı ve iklimi için ne sormak istersin?',
  countries: 'Ülkeler arası iklim ve karbon salımı için ne sormak istersin?',
  findings: 'Bulgular hakkında ne sormak istersin?',
}

export function suggestionHeading(context: SuggestionContext): string {
  return HEADINGS[suggestionKind(context)]
}

function texts(context: SuggestionContext, kind: SuggestionKind): [string, string, string] {
  const { siteName, compareSiteName, variable } = context
  const word = VARIABLE_WORDS[variable]
  const scenario = SCENARIOS[context.scenario]
  const years = `${context.startYear}–${context.endYear}`

  if (kind === 'site') {
    const others = VARIABLE_ORDER.filter((id) => id !== variable).map((id) => VARIABLE_WORDS[id]).join(' ve ')
    // NDVI için uzun dönem eğilimi üretilmez; soru dönem ve anlamlılık iddiası taşımaz.
    const first = variable === 'NDVI'
      ? `${siteName} için ${word} verisi ne gösteriyor?`
      : `${siteName} için ${context.period ? `${context.period.start}–${context.period.end} ` : ''}${word} eğilimi anlamlı mı?`
    return [first, `${siteName} alanında ${others} nasıl değişti?`, `${siteName} ile en çok ayrışan alanı bul.`]
  }
  if (kind === 'compare') {
    return [
      `${siteName} ile ${compareSiteName} alanlarını ${word} açısından karşılaştır.`,
      `${siteName} ile ${compareSiteName} hangi değişkende en çok ayrışıyor?`,
      'Benzer örüntü gösteren başka bir alan çifti var mı?',
    ]
  }
  if (kind === 'country') {
    const name = COUNTRY_NAMES[context.countries[0]]
    return [
      `${name} için ${years} CO₂ değişimini özetle.`,
      `${name} emisyonunu yüzde yirmi azaltırsa ne kadar eder?`,
      `${name} için ${context.projectionYear} yılı ${scenario} sıcaklık projeksiyonunu yorumla.`,
    ]
  }
  if (kind === 'countries') {
    const names = context.countries.map((iso) => COUNTRY_NAMES[iso]).join(', ')
    return [
      `${names} için ${years} CO₂ değişimini karşılaştır.`,
      `${names} için kişi başına CO₂ salımına bakınca sıralama değişiyor mu?`,
      `${names} için ${context.projectionYear} yılı ${scenario} sıcaklık projeksiyonlarını karşılaştır.`,
    ]
  }
  if (kind === 'findings') {
    return [
      'Çalışma alanlarında öne çıkan vakaları özetle.',
      'Anlamlı çıkmayan eğilimler hangileri?',
      'Ayrışan alan çiftlerini listele.',
    ]
  }
  return [
    'Trabzon’daki sıcaklık değişimini incele.',
    'Ankara ve Antalya’yı karşılaştır.',
    'Hangi alanlarda anlamlı sıcaklık artışı var?',
  ]
}

/** Seçime göre tam üç öneri. Saf fonksiyon. */
export function buildSuggestions(context: SuggestionContext): Suggestion[] {
  const kind = suggestionKind(context)
  const key = kind === 'site' || kind === 'compare'
    ? [context.siteName, context.compareSiteName, context.variable].join('|')
    : kind === 'country' || kind === 'countries'
      ? [context.countries.join('+'), context.startYear, context.endYear, context.scenario, context.projectionYear].join('|')
      : ''
  return texts(context, kind).map((text, index) => ({ id: `${kind}:${key}:${index}`, label: text, message: text }))
}
