import { create } from 'zustand'
import { IDLE_ANALYSIS } from '../analysis/loader'
import type { CosmicState, CosmicStore } from './types'

export const initialState: CosmicState = {
  focusedBody: 'earth',
  compareTargets: [],
  cameraMode: 'overview',
  activeView: 'home',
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
  analysis: IDLE_ANALYSIS,
}

let messageCounter = 0
const nextMessageId = () => `msg-${Date.now().toString(36)}-${(messageCounter++).toString(36)}`

/**
 * Uygulamanın tek ortak store'u. 3D sahne ve ASTRA aynı durumu okur;
 * LLM komutları da yalnızca buradaki aksiyonlar üzerinden etki eder.
 */
export const useCosmicStore = create<CosmicStore>()((set) => ({
  ...initialState,

  focusBody: (body) => set({ focusedBody: body, cameraMode: 'focus', compareTargets: [] }),

  compareBodies: (bodies) =>
    set({ compareTargets: bodies, cameraMode: 'compare', activePanel: 'compare' }),

  setCameraMode: (mode) => set({ cameraMode: mode }),
  // "Space Data" görünümü analiz panelidir.
  setActiveView: (view) =>
    set(view === 'data' ? { activeView: view, analysisPanelOpen: true } : { activeView: view }),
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
    set((state) => ({ chat: { ...state.chat, isOpen: false, isFullscreen: false } })),
  toggleChat: () =>
    set((state) => ({
      chat: { ...state.chat, isOpen: !state.chat.isOpen, isFullscreen: false },
    })),
  setChatFullscreen: (isFullscreen) =>
    set((state) => ({
      chat: { ...state.chat, isFullscreen, isOpen: isFullscreen ? true : state.chat.isOpen },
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
      if (state.compareMode && state.selectedSiteId) {
        // A alanına yeniden tıklamak karşılaştırmayı değiştirmez.
        return siteId === state.selectedSiteId ? {} : { compareSiteId: siteId, analysisPanelOpen: true }
      }
      return { selectedSiteId: siteId, compareSiteId: null, analysisPanelOpen: true }
    }),

  showAnalysis: (siteId, compareSiteId, variable) =>
    set((state) => {
      const known = (id: string) => state.sites.some((site) => site.id === id)
      if (!known(siteId) || (compareSiteId !== null && (!known(compareSiteId) || compareSiteId === siteId))) return {}
      return {
        selectedSiteId: siteId, compareSiteId, compareMode: compareSiteId !== null,
        variable: variable ?? state.variable, analysisPanelOpen: true,
      }
    }),

  setCompareMode: (compareMode) =>
    set((state) => ({ compareMode, compareSiteId: compareMode ? state.compareSiteId : null })),

  setVariable: (variable) => set({ variable }),
  setAnalysis: (analysis) => set({ analysis }),
  openAnalysisPanel: () => set({ analysisPanelOpen: true }),
  closeAnalysisPanel: () =>
    set((state) => ({
      analysisPanelOpen: false, selectedSiteId: null, compareSiteId: null, compareMode: false,
      activeView: state.activeView === 'data' ? 'home' : state.activeView,
    })),
}))
