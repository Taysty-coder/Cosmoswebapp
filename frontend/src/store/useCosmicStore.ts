import { create } from 'zustand'
import type { CosmicState, CosmicStore } from './types'

export const initialState: CosmicState = {
  focusedBody: 'earth',
  compareTargets: [],
  cameraMode: 'overview',
  activeView: 'home',
  activePanel: null,
  chat: { isOpen: false, isFullscreen: false, messages: [], isLoading: false },
  dataContext: { activeDatasetId: null, chart: null },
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
  setActiveView: (view) => set({ activeView: view }),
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
}))
