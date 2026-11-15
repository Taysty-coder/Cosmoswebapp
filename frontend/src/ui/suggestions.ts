import type { VariableId } from '../analysis/types'
import { COUNTRY_NAMES, type Country } from '../emissions/types'
import { SCENARIOS, type Scenario } from '../future/types'
import type { ActiveView } from '../store/types'

/**
 * Seçime göre AURA soru önerileri.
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
  /** Görsel gruplama; sayısal bir bulgu veya sonuç değildir. */
  topic: 'evidence' | 'connections' | 'outlook'
  /** Kartta sorunun kapsamını açıklayan kısa metin. */
  detail: string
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
const VARIABLE_FUTURE_WORDS: Record<VariableId, string> = {
  T2M: 'sıcaklığın', PRECTOTCORR: 'yağışın', NDVI: 'bitki örtüsünün',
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
  site: 'Bu alanın hikâyesini keşfet',
  compare: 'İki alan, ortak bir soru',
  country: 'Geçmişten geleceğe bir bakış',
  countries: 'Ülkeleri bugün ve gelecekte karşılaştır',
  findings: 'Bulguların arkasındaki kanıtlar',
}

export function suggestionHeading(context: SuggestionContext): string {
  return HEADINGS[suggestionKind(context)]
}

type SuggestionText = Omit<Suggestion, 'id'>

function texts(context: SuggestionContext, kind: SuggestionKind): [SuggestionText, SuggestionText, SuggestionText] {
  const { siteName, compareSiteName, variable } = context
  const word = VARIABLE_WORDS[variable]
  const hasTrendScenario = variable === 'T2M'
  const scenario = SCENARIOS[context.scenario]
  const years = `${context.startYear}–${context.endYear}`
  // Bölgesel devam senaryosu en fazla beş yıl uzatılır; ülke modelinin seçili yılı kullanılmaz.
  const outlookYear = (context.period?.end ?? 2025) + 5
  const period = context.period ? `${context.period.start}–${context.period.end} ` : ''
  const alternativeScenario = SCENARIOS[context.scenario === 'ssp126' ? 'ssp370' : 'ssp126']

  if (kind === 'site') {
    const others = VARIABLE_ORDER.filter((id) => id !== variable).map((id) => VARIABLE_WORDS[id]).join(' ve ')
    return [
      {
        topic: 'evidence',
        label: `${siteName}: ${word} nasıl değişti?`,
        detail: variable === 'NDVI' ? 'Gözlenen dönem, mevsimler ve veri kalitesi' : 'Eğilimin yönü, gücü ve belirsizliği',
        message: variable === 'NDVI'
          ? `${siteName} için bitki örtüsü (NDVI) gözlemlerini analiz et. Mevcut veri dönemini, mevsimsel örüntüyü, kalite filtresinden kalan boşlukları ve kısa dönem değişimini açıkla. Yeterli geçmiş yoksa uzun dönem eğilimi çıkarma.`
          : `${siteName} için ${period}${word} değişimini analiz et. Hesaplanan eğilimin yönünü, büyüklüğünü, belirsizliğini ve veri kapsamını kanıtlarıyla açıkla. İstatistiksel anlamlılığı gündelik dilde yorumla; sonuç anlamlı değilse değişim yok deme.`,
      },
      {
        topic: 'connections',
        label: `${siteName}: ${word} diğer göstergelerle nasıl ilişkili?`,
        detail: 'Sıcaklık, yağış ve bitki örtüsünü birlikte oku',
        message: `${siteName} alanında ${word} ile ${others} arasındaki örüntüleri incele. Hesaplanan ilişkileri veri kapsamı ve çözünürlük farklarıyla yorumla. Gözlenen ilişkiyi olası açıklamalardan ayır; korelasyonu neden olarak sunma. Sonunda sınanabilecek bir araştırma sorusu öner.`,
      },
      {
        topic: 'outlook',
        label: hasTrendScenario ? `${siteName}: ${outlookYear} için ne söylenebilir?` : `${siteName}: ${VARIABLE_FUTURE_WORDS[variable]} geleceği için ne söylenebilir?`,
        detail: hasTrendScenario ? 'Mevcut eğilim sürerse: koşullu bir senaryo' : 'Verinin izin verdiği yorumlar ve eksik kanıtlar',
        message: !hasTrendScenario
          ? `${siteName} için mevcut ${word} gözlemleri gelecekteki değişim hakkında ne söyleyebilir? Bölgesel gelecek değerlendirmesini kullan; sayısal tahmin için desteklenen bir model yoksa bunu açıkla. Eksik gözlemleri, diğer göstergelerin katkısını ve güvenilir bir tahmin için gereken ek veri ve modelleri belirt.`
          : `${siteName} alanında mevcut ${word} eğilimi sürerse ${outlookYear} için ne söylenebilir? Son gözlem yılına göre koşullu değişimi ve eğilim belirsizliğini açıkla. Bunu hava tahmini veya iklim modeli projeksiyonu olarak sunma; senaryonun sınırlarını ve sonucu değiştirebilecek etkenleri belirt.`,
      },
    ]
  }
  if (kind === 'compare') {
    return [
      {
        topic: 'evidence', label: `${siteName} ile ${compareSiteName}: ${word} nerede ayrışıyor?`,
        detail: 'Aynı dönem ve yöntemle, kanıta dayalı karşılaştırma',
        message: `${siteName} ile ${compareSiteName} alanlarını ${word} açısından karşılaştır. Ortak dönem, veri kapsamı, eğilim büyüklükleri ve belirsizlikleriyle en önemli benzerlik ve farkı açıkla. Sıralamayı tek başına risk veya nedensellik olarak yorumlama.`,
      },
      {
        topic: 'connections', label: `${siteName} ile ${compareSiteName}: değişimler birlikte mi ilerliyor?`,
        detail: 'Sıcaklık, yağış ve bitki örtüsü arasındaki örüntüler',
        message: `${siteName} ile ${compareSiteName} alanlarının sıcaklık, yağış ve bitki örtüsü örüntülerini birlikte incele. Hangi göstergelerde benzerlik, hangilerinde ayrışma var? Hesaplanmış ilişkiler ile olası açıklamaları ayır; eksik veri ve farklı çözünürlükleri hesaba kat.`,
      },
      {
        topic: 'outlook', label: hasTrendScenario ? `Bu iki alan ${outlookYear} için ne anlatıyor?` : `Bu iki alanda ${VARIABLE_FUTURE_WORDS[variable]} geleceği için ne söylenebilir?`,
        detail: hasTrendScenario ? 'Her alan için koşullu değişim ve belirsizlik' : 'Tahmin yapabilmek için hangi kanıtlar gerekli?',
        message: !hasTrendScenario
          ? `${siteName} ve ${compareSiteName} için mevcut ${word} verileri geleceğe ilişkin hangi yorumları destekler? Her alanın bölgesel gelecek değerlendirmesini al; desteklenen bir model yoksa sayısal tahmin üretmeden eksikleri ve izlenmesi gereken göstergeleri karşılaştır.`
          : `${siteName} ve ${compareSiteName} alanlarında mevcut ${word} eğilimleri sürerse ${outlookYear} için ne söylenebilir? Her alanın bölgesel gelecek değerlendirmesini al; son gözlem yılına göre koşullu değişimleri ve belirsizlik aralıklarını karşılaştır. Bunların hava tahmini veya iklim modeli projeksiyonu olmadığını ve aralıkların sıralama için ne anlama geldiğini açıkla.`,
      },
    ]
  }
  if (kind === 'country') {
    const name = COUNTRY_NAMES[context.countries[0]]
    return [
      {
        topic: 'evidence', label: `${name}: karbon salımında ne değişti?`, detail: `${years} · Toplam ve kişi başına CO₂`,
        message: `${name} için ${years} CO₂ değişimini toplam ve kişi başına salımla analiz et. En son geçerli gözlem yılını, değişimin büyüklüğünü, birimleri ve kaynağı belirt. Eksik yılları tamamlanmış gibi sunma; iki ölçünün farklı hikâyeler anlatıp anlatmadığını açıkla.`,
      },
      {
        topic: 'outlook', label: `${name}: ${context.projectionYear} iklimi nasıl değişebilir?`, detail: `${scenario} · Ülke içindeki örnek alan`,
        message: `${name} içindeki örnek alan için ${context.projectionYear} yılı ${scenario} sıcaklık projeksiyonunu analiz et. Referans döneme göre model medyanını, model aralığını ve model sayısını kanıtlarıyla yorumla. Bunun ülke ortalaması veya hava tahmini değil, senaryoya bağlı örnek alan projeksiyonu olduğunu açıkla.`,
      },
      {
        topic: 'outlook', label: `${name}: farklı emisyon yolları neyi değiştirir?`, detail: `${context.projectionYear} · ${scenario} ve ${alternativeScenario}`,
        message: `${name} içindeki örnek alanın ${context.projectionYear} sıcaklık projeksiyonunu ${scenario} ve ${alternativeScenario} için ayrı ayrı incele ve karşılaştır. Her senaryonun model medyanı ile yayılımını yorumla. Senaryoları ülkenin kendi CO₂ azaltımının doğrudan sonucu veya gerçekleşme olasılığı olarak sunma.`,
      },
    ]
  }
  if (kind === 'countries') {
    const names = context.countries.map((iso) => COUNTRY_NAMES[iso]).join(', ') || 'Seçili ülkeler'
    return [
      {
        topic: 'evidence', label: `${names}: karbon salımındaki fark ne?`, detail: `${years} · Toplam ve kişi başına CO₂`,
        message: `${names} için ${years} CO₂ değişimini karşılaştır. Toplam ve kişi başına salımı ayrı ayrı incele: sıralama nasıl değişiyor ve neden bu iki ölçü birlikte okunmalı? En son ortak geçerli yılı, değişimi, birimleri ve eksik verileri açıkla.`,
      },
      {
        topic: 'outlook', label: `${context.projectionYear} için ısınma nasıl farklılaşıyor?`, detail: `${names} · ${scenario}`,
        message: `${names} içindeki örnek alanlar için ${context.projectionYear} yılı ${scenario} sıcaklık projeksiyonlarını karşılaştır. Model medyanlarını, model yayılımlarını, model sayısını ve referans dönemini kanıtlarıyla ver. Örtüşen aralıkları yorumla; bu örnek alanları ülke ortalaması gibi sunma veya kesin risk sıralaması çıkarma.`,
      },
      {
        topic: 'outlook', label: 'Emisyon yolu değişirse gelecek nasıl farklılaşır?', detail: `${context.projectionYear} · ${scenario} ve ${alternativeScenario}`,
        message: `${names} içindeki örnek alanların ${context.projectionYear} sıcaklık projeksiyonlarını ${scenario} ve ${alternativeScenario} senaryolarıyla karşılaştır. Her iki senaryonun hesaplanmış sonuçlarına dayanarak medyan ve model aralıklarının ne anlattığını açıkla. Senaryoları olasılık, kesin tahmin veya ülkelerin kendi salımlarına ait nedensel etki olarak yorumlama.`,
      },
    ]
  }
  if (kind === 'findings') {
    return [
      { topic: 'evidence', label: 'Verilerde öne çıkan değişim ne?', detail: 'Bulgu, dönem ve kaynak birlikte', message: 'Çalışma alanlarında öne çıkan vakaları hesaplanmış bulgularla özetle. En güçlü kanıtı, belirsizliği ve veri kapsamını ayrı ayrı açıkla.' },
      { topic: 'connections', label: 'Hangi sonuçlar daha dikkatli yorumlanmalı?', detail: 'Anlamlılık, eksik gözlemler ve çözünürlük', message: 'Çalışma alanlarında hangi eğilimler anlamlı değil veya veri yetersizliğinden yorumlanamıyor? Değişim yok demeden, belirsizliğin kaynağını ve hangi ek gözlemlerin yardımcı olacağını açıkla.' },
      { topic: 'connections', label: 'Birlikte incelenmeye değer iki alan bul', detail: 'Benzerlikler, ayrışmalar ve yeni bir araştırma sorusu', message: 'Ayrışan alan çiftlerini incele. Kanıtı en açık olan bir çifti seç, farkın neden araştırmaya değer olduğunu açıkla ve tıklanabilir karşılaştırma öner.' },
    ]
  }
  return [
    { topic: 'evidence', label: 'Bursa (Nilüfer) nasıl değişiyor?', detail: 'Sıcaklık, yağış ve bitki örtüsü', message: 'Bursa (Nilüfer) çalışma alanının sıcaklık, yağış ve bitki örtüsü değişimini analiz et. Her göstergenin gerçek dönemini ve veri kapsamını kullan, en önemli bulguyu belirsizliği ve kaynağıyla açıkla.' },
    { topic: 'connections', label: 'Bölgeler arasında nasıl bir fark var?', detail: 'Ankara ve Antalya örnek alanları', message: 'Ankara ve Antalya çalışma alanlarını sıcaklık ve yağış açısından karşılaştır. Eğilimlerin büyüklüklerini, belirsizliklerini ve veri kapsamını kullan; farkların olası açıklamalarını kanıttan ayır.' },
    { topic: 'outlook', label: 'Türkiye’de geleceğin iklimi nasıl olabilir?', detail: 'Seçili senaryoda ülke içindeki örnek alan', message: `Türkiye içindeki örnek alan için ${context.projectionYear} yılı ${scenario} sıcaklık projeksiyonunu incele. Referans dönem, model medyanı ve model yayılımıyla yorumla; bu alanın ülke ortalaması olmadığını belirt.` },
  ]
}

/** Seçime göre tam üç öneri. Saf fonksiyon. */
export function buildSuggestions(context: SuggestionContext): Suggestion[] {
  const kind = suggestionKind(context)
  const key = kind === 'site' || kind === 'compare'
    ? [context.siteName, context.compareSiteName, context.variable, context.period?.start, context.period?.end].join('|')
    : kind === 'country' || kind === 'countries'
      ? [context.countries.join('+'), context.startYear, context.endYear, context.scenario, context.projectionYear].join('|')
      : [context.scenario, context.projectionYear].join('|')
  return texts(context, kind).map((text, index) => ({ id: `${kind}:${key}:${index}`, ...text }))
}
