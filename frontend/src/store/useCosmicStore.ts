import { create } from 'zustand'
import { IDLE_ANALYSIS } from '../analysis/loader'
import type { CosmicState, CosmicStore, CountrySheet } from './types'
import { COUNTRY_NAMES, DEFAULT_EMISSIONS, type Country } from '../emissions/types'
import { DEFAULT_FUTURE, validFutureSelection } from '../future/types'

export const initialState: CosmicState = {
  emissionsSelection: DEFAULT_EMISSIONS,
  futureSelection: DEFAULT_FUTURE,
  focusedBody: 'earth',
  compareTargets: [],
  cameraMode: 'overview',
  activeView: 'home',
  chatOriginView: 'home',
  activePanel: null,
  chat: { isOpen: false, isFullscreen: false, messages: [], isLoading: false, error: null, pendingCommands: [] },
  dataContext: { activeDatasetId: null, chart: null },
  sites: [],
  sitesStatus: 'idle',
  selectedSiteId: null,
  compareSiteId: null,
  compareMode: false,
  variable: 'T2M',
  analysisPanelOpen: false,
  siteSheet: null,
  analysis: IDLE_ANALYSIS,
  countryCatalog: [],
  countryCatalogStatus: 'idle',
  countrySheet: null,
}

const COUNTRY_ORDER = Object.keys(COUNTRY_NAMES) as Country[]
const isCountryView = (view: string) => view === 'emissions' || view === 'future'

let messageCounter = 0
const nextMessageId = () => `msg-${Date.now().toString(36)}-${(messageCounter++).toString(36)}`

/**
 * Uygulamanın tek ortak store'u. 3D sahne ve ASTRA aynı durumu okur;
 * LLM komutları da yalnızca buradaki aksiyonlar üzerinden etki eder.
 */
export const useCosmicStore = create<CosmicStore>()((set) => ({
  ...initialState,
  setEmissionsSelection: (selection) => set(() => {
    if (!selection.countries.length || new Set(selection.countries).size !== selection.countries.length ||
        !selection.countries.every((c) => c in COUNTRY_NAMES) ||
        !Number.isInteger(selection.start_year) || !Number.isInteger(selection.end_year) ||
        selection.start_year < 2001 || selection.end_year > 2025 || selection.start_year >= selection.end_year ||
        !Number.isInteger(selection.focus_year) || selection.focus_year < selection.start_year || selection.focus_year > selection.end_year ||
        !['co2', 'co2_per_capita'].includes(selection.metric)) return {}
    return { emissionsSelection: { ...selection, countries: [...selection.countries] } }
  }),

  setFutureSelection: (selection) => set(() =>
    validFutureSelection(selection) ? { futureSelection: { ...selection, countries: [...selection.countries] } } : {}),

  focusBody: (body) => set({ focusedBody: body, cameraMode: 'focus', compareTargets: [] }),

  compareBodies: (bodies) =>
    set({ compareTargets: bodies, cameraMode: 'compare', activePanel: 'compare' }),

  setCameraMode: (mode) => set({ cameraMode: mode }),
  setActiveView: (view) =>
    set((state) => {
      const siteSheet = view === 'data' ? state.siteSheet : null
      // Ülke alt sayfası: `future` Projeksiyon sekmesini açar; `emissions` önceki CO₂ sekmesini
      // korur, başka yerden gelince kapalı başlar.
      const countrySheet: CountrySheet | null = view === 'future'
        ? 'projection'
        : view === 'emissions' && isCountryView(state.activeView) && state.countrySheet !== 'projection' ? state.countrySheet : null
      if (view === 'astra') return {
        activeView: view, analysisPanelOpen: false,
        chatOriginView: state.activeView === 'astra' ? state.chatOriginView : state.activeView,
        chat: { ...state.chat, isOpen: true, isFullscreen: true },
      }
      const chatUpdate = state.activeView === 'astra' && state.chat.isFullscreen ? { chat: { ...state.chat, isFullscreen: false } } : {}
      const regionalSelection = view === 'explore' ? { compareMode: false, compareSiteId: null } : {}
      return { activeView: view, analysisPanelOpen: view === 'data', siteSheet, countrySheet, ...chatUpdate, ...regionalSelection }
    }),

  openPanel: (panel) => set({ activePanel: panel }),
  closePanel: () => set({ activePanel: null }),

  showDataset: (datasetId) =>
    set((state) => ({
      dataContext: { ...state.dataContext, activeDatasetId: datasetId },
      activePanel: 'data',
    })),

  setChart: (chart) => set((state) => ({ dataContext: { ...state.dataContext, chart } })),

  openChat: () => set((state) => ({ chat: { ...state.chat, isOpen: true } })),
  closeChat: () =>
    set((state) => ({
      chat: { ...state.chat, isOpen: false, isFullscreen: false },
      activeView: state.activeView === 'astra' ? state.chatOriginView : state.activeView,
      ...(state.activeView === 'astra' && { analysisPanelOpen: state.chatOriginView === 'data' }),
    })),
  toggleChat: () =>
    set((state) => ({
      chat: { ...state.chat, isOpen: !state.chat.isOpen, isFullscreen: false },
    })),
  setChatFullscreen: (isFullscreen) =>
    set((state) => ({
      chat: { ...state.chat, isFullscreen, isOpen: isFullscreen ? true : state.chat.isOpen },
      chatOriginView: isFullscreen && state.activeView !== 'astra' ? state.activeView : state.chatOriginView,
      activeView: isFullscreen ? 'astra' : (state.activeView === 'astra' ? state.chatOriginView : state.activeView),
      ...(isFullscreen ? { analysisPanelOpen: false } : state.activeView === 'astra' ? { analysisPanelOpen: state.chatOriginView === 'data' } : {}),
    })),

  addMessage: (message) => {
    const id = nextMessageId()
    set((state) => ({
      chat: {
        ...state.chat,
        messages: [...state.chat.messages, { ...message, id, createdAt: Date.now() }],
      },
    }))
    return id
  },

  appendToMessage: (id, delta) =>
    set((state) => ({
      chat: {
        ...state.chat,
        messages: state.chat.messages.map((m) => (m.id === id ? { ...m, text: m.text + delta } : m)),
      },
    })),

  setChatLoading: (isLoading) => set((state) => ({ chat: { ...state.chat, isLoading } })),
  setChatError: (error) => set((state) => ({ chat: { ...state.chat, error } })),
  updateMessage: (id, update) => set((state) => ({
    chat: { ...state.chat, messages: state.chat.messages.map((m) => m.id === id ? { ...m, ...update } : m) },
  })),
  recordCommands: (pendingCommands) => set((state) => ({ chat: { ...state.chat, pendingCommands } })),

  setSites: (sites) => set({ sites, sitesStatus: 'ready' }),
  setSitesStatus: (sitesStatus) => set({ sitesStatus }),

  selectSite: (siteId) =>
    set((state) => {
      if (!state.sites.some((site) => site.id === siteId)) return {}
      // Yeni A alanında yalnızca kart görünür; ikinci alan (B) seçilince karşılaştırma
      // grafiği alt sayfada açılır.
      if (state.activeView === 'explore') {
        return { selectedSiteId: siteId, compareSiteId: null, siteSheet: null }
      }
      if (state.compareMode && state.selectedSiteId) {
        // A alanına yeniden tıklamak karşılaştırmayı değiştirmez.
        return siteId === state.selectedSiteId ? {} : { compareSiteId: siteId, analysisPanelOpen: true, activeView: 'data', siteSheet: 'chart' }
      }
      return { selectedSiteId: siteId, compareSiteId: null, analysisPanelOpen: true, activeView: 'data', siteSheet: null }
    }),

  showAnalysis: (siteId, compareSiteId, variable) =>
    set((state) => {
      const known = (id: string) => state.sites.some((site) => site.id === id)
      if (!known(siteId) || (compareSiteId !== null && (!known(compareSiteId) || compareSiteId === siteId))) return {}
      return {
        selectedSiteId: siteId, compareSiteId, compareMode: compareSiteId !== null,
        variable: variable ?? state.variable, analysisPanelOpen: true, activeView: 'data',
        // ASTRA öneri kartı açıkça bir analiz göstermeyi ister: grafik açılır.
        siteSheet: 'chart',
      }
    }),

  setCompareMode: (compareMode) =>
    set((state) => ({ compareMode, compareSiteId: compareMode ? state.compareSiteId : null })),
  setSiteSheet: (siteSheet) => set({ siteSheet }),

  setVariable: (variable) => set({ variable }),
  setAnalysis: (analysis) => set({ analysis }),
  openAnalysisPanel: () => set({ analysisPanelOpen: true }),
  closeAnalysisPanel: () =>
    set((state) => ({
      analysisPanelOpen: false, selectedSiteId: null, compareSiteId: null, compareMode: false, siteSheet: null,
      activeView: state.activeView === 'data' ? 'home' : state.activeView,
    })),

  setCountryCatalog: (countryCatalog) => set({ countryCatalog, countryCatalogStatus: 'ready' }),
  setCountryCatalogStatus: (countryCatalogStatus) => set({ countryCatalogStatus }),

  toggleCountry: (iso) =>
    set((state) => {
      if (!(iso in COUNTRY_NAMES)) return {}
      const current = state.emissionsSelection.countries
      const active = current.includes(iso)
      if (active && current.length === 1) return {}
      const countries = COUNTRY_ORDER.filter((c) => (c === iso ? !active : current.includes(c)))
      return {
        emissionsSelection: { ...state.emissionsSelection, countries },
        futureSelection: { ...state.futureSelection, countries: [...countries] },
      }
    }),

  setCountrySheet: (countrySheet) =>
    set((state) => {
      if (!isCountryView(state.activeView)) return {}
      const activeView = countrySheet === 'projection' ? 'future' : 'emissions'
      return { countrySheet, activeView }
    }),
}))
